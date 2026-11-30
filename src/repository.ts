import { createClient } from '@supabase/supabase-js'
import { exampleTasks } from './example-tasks'
import type { Activity, Comment, Status, Task, TaskInput } from './model'

interface TaskDetails {
  comments: Comment[]
  activity: Activity[]
}

export interface BoardRepository {
  load(): Promise<Task[]>
  create(tasks: TaskInput[]): Promise<Task[]>
  update(id: string, changes: Partial<TaskInput>): Promise<Task>
  remove(id: string): Promise<void>
  details(id: string): Promise<TaskDetails>
  comment(id: string, body: string): Promise<Comment>
}

interface PageResult<T> {
  data: T[] | null
  error: { message: string } | null
}

async function readPages<T>(read: (first: number, last: number) => PromiseLike<PageResult<T>>) {
  const size = 250
  const rows: T[] = []
  for (let first = 0; ; first += size) {
    const { data, error } = await read(first, first + size - 1)
    if (error) throw new Error(error.message)
    if (data) rows.push(...data)
    if (!data || data.length < size) return rows
  }
}

function cloudRepository(url: string, key: string): BoardRepository {
  const client = createClient(url, key)
  let connection: Promise<void> | undefined

  function connect() {
    connection ??= (async () => {
      const current = await client.auth.getSession()
      if (current.error) throw current.error
      if (!current.data.session) {
        const signIn = await client.auth.signInAnonymously()
        if (signIn.error) throw signIn.error
        if (!signIn.data.session) throw new Error('Supabase did not return a guest session.')
      }
    })().finally(() => { connection = undefined })
    return connection
  }

  return {
    async load() {
      await connect()
      return readPages<Task>((first, last) => client.from('tasks').select()
        .order('created_at', { ascending: false }).order('id').range(first, last))
    },
    async create(tasks) {
      const { data, error } = await client.from('tasks').insert(tasks).select()
      if (error) throw error
      return data
    },
    async update(id, changes) {
      const { data, error } = await client.from('tasks').update(changes).eq('id', id).select().single()
      if (error) throw error
      return data
    },
    async remove(id) {
      const { error } = await client.from('tasks').delete().eq('id', id).select('id').single()
      if (error) throw error
    },
    async details(id) {
      const [comments, activity] = await Promise.all([
        readPages<Comment>((first, last) => client.from('task_comments').select('id, body, created_at')
          .eq('task_id', id).order('created_at').order('id').range(first, last)),
        readPages<Activity>((first, last) => client.from('task_activity')
          .select('id, kind, from_status, to_status, created_at').eq('task_id', id)
          .order('created_at', { ascending: false }).order('id').range(first, last)),
      ])
      return { comments, activity }
    },
    async comment(id, body) {
      const { data, error } = await client.from('task_comments').insert({ task_id: id, body })
        .select('id, body, created_at').single()
      if (error) throw error
      return data
    },
  }
}

interface PreviewBoard {
  tasks: Task[]
  details: Record<string, TaskDetails>
}

function previewRepository(): BoardRepository {
  const storageKey = 'relay-preview-v1'

  function write(board: PreviewBoard) {
    localStorage.setItem(storageKey, JSON.stringify(board))
  }

  function entry(kind: Activity['kind'], from_status: Status | null, to_status: Status | null): Activity {
    return { id: crypto.randomUUID(), kind, from_status, to_status, created_at: new Date().toISOString() }
  }

  function add(board: PreviewBoard, inputs: TaskInput[]) {
    const tasks = inputs.map((input) => ({
      ...input, id: crypto.randomUUID(), user_id: 'local-preview', created_at: new Date().toISOString(),
    }))
    for (const task of tasks) {
      board.details[task.id] = { comments: [], activity: [entry('created', null, task.status)] }
    }
    board.tasks.unshift(...tasks)
    return tasks
  }

  function read(): PreviewBoard {
    const saved = localStorage.getItem(storageKey)
    if (saved) return JSON.parse(saved)
    const board = { tasks: [], details: {} }
    add(board, exampleTasks())
    write(board)
    return board
  }

  return {
    async load() { return read().tasks },
    async create(inputs) {
      const board = read()
      const tasks = add(board, inputs)
      write(board)
      return tasks
    },
    async update(id, changes) {
      const board = read()
      const index = board.tasks.findIndex((task) => task.id === id)
      const previous = board.tasks[index]
      if (!previous) throw new Error('This task is no longer on the board.')
      const next = { ...previous, ...changes }
      board.tasks[index] = next
      const activity = board.details[id].activity
      if (previous.status !== next.status) activity.unshift(entry('moved', previous.status, next.status))
      const fields = ['title', 'description', 'priority', 'due_date', 'labels'] as const
      if (fields.some((field) => JSON.stringify(previous[field]) !== JSON.stringify(next[field]))) {
        activity.unshift(entry('edited', null, null))
      }
      write(board)
      return next
    },
    async remove(id) {
      const board = read()
      board.tasks = board.tasks.filter((task) => task.id !== id)
      delete board.details[id]
      write(board)
    },
    async details(id) {
      const details = read().details[id]
      if (!details) throw new Error('This task is no longer on the board.')
      return details
    },
    async comment(id, body) {
      const board = read()
      if (!board.details[id]) throw new Error('This task is no longer on the board.')
      const comment = { id: crypto.randomUUID(), body, created_at: new Date().toISOString() }
      board.details[id].comments.push(comment)
      write(board)
      return comment
    },
  }
}

export const isPreview = import.meta.env.DEV && import.meta.env.VITE_LOCAL_PREVIEW === 'true'

export function createRepository() {
  if (isPreview) return previewRepository()
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) {
    throw new Error('Set the Supabase project URL and publishable key, then restart the app.')
  }
  return cloudRepository(url, key)
}

export function errorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    for (const message of [
      ['anonymous sign-ins are disabled', 'Guest access is disabled in this Supabase project.'],
      ['rate limit', 'Too many guest sessions were started. Please try again in a few minutes.'],
      ['failed to fetch', 'The board couldn’t reach Supabase. Check your connection and try again.'],
    ]) {
      if (error.message.toLowerCase().includes(message[0])) return message[1]
    }
    return error.message
  }
  return 'Something went wrong. Please try again.'
}
