export const COLUMNS = [
  { id: 'todo', label: 'To Do', empty: 'Add a task to plan what’s next.' },
  { id: 'in_progress', label: 'In Progress', empty: 'Move a task here when you start.' },
  { id: 'in_review', label: 'In Review', empty: 'Move finished work here for a check.' },
  { id: 'done', label: 'Done', empty: 'Completed tasks will appear here.' },
] as const

export type Status = (typeof COLUMNS)[number]['id']
export type Priority = 'low' | 'normal' | 'high'

export interface TaskInput {
  title: string
  description: string
  status: Status
  priority: Priority
  due_date: string | null
  labels: string[]
}

export interface Task extends TaskInput {
  id: string
  user_id: string
  created_at: string
}

export interface Comment {
  id: string
  body: string
  created_at: string
}

export interface Activity {
  id: string
  kind: 'created' | 'moved' | 'edited'
  from_status: Status | null
  to_status: Status | null
  created_at: string
}

export interface Filters {
  search: string
  priority: Priority | ''
  label: string
}

export const EMPTY_FILTERS: Filters = { search: '', priority: '', label: '' }

export function statusLabel(status: Status | null) {
  return COLUMNS.find((column) => column.id === status)?.label ?? ''
}

export function dateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function dateFromToday(days: number, today = new Date()) {
  const date = new Date(today)
  date.setDate(date.getDate() + days)
  return dateKey(date)
}

export function dueState(task: Pick<TaskInput, 'due_date' | 'status'>, today = new Date()) {
  if (!task.due_date || task.status === 'done') return 'neutral'
  if (task.due_date < dateKey(today)) return 'overdue'
  if (task.due_date === dateKey(today)) return 'today'
  if (task.due_date <= dateFromToday(3, today)) return 'soon'
  return 'neutral'
}

export function shortDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
    .format(new Date(`${date}T12:00:00`))
}

export function fullTimestamp(date: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    .format(new Date(date))
}

export function filterTasks(tasks: Task[], filters: Filters) {
  const query = filters.search.trim().toLowerCase()
  const label = filters.label.toLowerCase()
  return tasks.filter((task) =>
    task.title.toLowerCase().includes(query) &&
    (!filters.priority || task.priority === filters.priority) &&
    (!label || task.labels.some((name) => name.toLowerCase() === label)),
  )
}

export function summarize(tasks: Task[], today = new Date()) {
  const completed = tasks.filter((task) => task.status === 'done').length
  const overdue = tasks.filter((task) => dueState(task, today) === 'overdue').length
  return {
    total: tasks.length,
    completed,
    overdue,
    completion: tasks.length ? Math.round(completed / tasks.length * 100) : 0,
  }
}

export function boardLabels(tasks: Task[]) {
  const labels = new Map<string, string>()
  for (const task of tasks) {
    for (const label of task.labels) {
      if (!labels.has(label.toLowerCase())) labels.set(label.toLowerCase(), label)
    }
  }
  return [...labels.values()].sort((first, second) => first.localeCompare(second))
}

export function labelTone(label: string) {
  const colors: Record<string, string> = {
    design: 'lilac',
    engineering: 'blue',
    research: 'mint',
    content: 'peach',
    operations: 'rose',
  }
  const key = label.toLowerCase()
  if (Object.hasOwn(colors, key)) return colors[key]
  const sum = Array.from(key).reduce((total, char) => total + char.codePointAt(0)!, 0)
  return ['lilac', 'blue', 'mint', 'peach', 'rose'][sum % 5]
}

export function parseLabels(input: string, existing: string[]) {
  const labels = new Map<string, string>()
  const choices = new Map(existing.map((label) => [label.toLowerCase(), label]))
  for (const value of input.split(',')) {
    const label = value.trim()
    const key = label.toLowerCase()
    if (label && !labels.has(key)) labels.set(key, choices.get(key) ?? label)
  }
  return [...labels.values()]
}
