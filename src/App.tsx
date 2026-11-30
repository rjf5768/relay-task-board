import {
  ArrowDownUp, ArrowRight, Check, ChevronRight, CircleAlert, CircleCheck, LayoutGrid, ListChecks,
  Menu, Plus, Search, Shield, Sparkles, Tag, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Board, StatusIcon } from './Board'
import { exampleTasks } from './example-tasks'
import {
  boardLabels, COLUMNS, dateKey, EMPTY_FILTERS, filterTasks, labelTone, statusLabel, summarize,
  type Filters, type Priority, type Status, type Task, type TaskInput,
} from './model'
import { createRepository, errorMessage, isPreview, type BoardRepository } from './repository'
import { TaskDialog } from './TaskDialog'

type Editor = { status: Status; task?: Task }

function useToday() {
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date()
      setToday((current) => dateKey(current) === dateKey(now) ? current : now)
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return today
}

function Brand() {
  return <div className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>Relay<span className="brand-period">.</span></div>
}

function Sidebar({ labels, filters, onFilter, onBoard, open, close }: {
  labels: string[]; filters: Filters; onFilter: (label: string) => void; onBoard: () => void
  open: boolean; close: () => void
}) {
  return <>
    {open && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={close} />}
    <aside id="sidebar" className={`sidebar${open ? ' sidebar-open' : ''}`} aria-label="Workspace navigation">
      <Brand />
      <div className="workspace-profile">
        <span className="workspace-avatar">W</span><span>Personal workspace</span>
      </div>
      <nav aria-label="Board views">
        <button type="button" className={`nav-button${!filters.label ? ' active' : ''}`}
          aria-pressed={!filters.label} onClick={onBoard}><LayoutGrid size={18} /> Board</button>
        {labels.length > 0 && <div className="sidebar-labels">
          <h2><Tag size={14} /> Labels</h2>
          {labels.map((label) => {
            const selected = label.toLowerCase() === filters.label.toLowerCase()
            return <button type="button" className={`nav-button label-nav${selected ? ' active' : ''}`}
              key={label} onClick={() => onFilter(selected ? '' : label)} aria-pressed={selected}>
              <span className={`label-dot ${labelTone(label)}`} />{label}
            </button>
          })}
        </div>}
      </nav>
      <div className="sidebar-footer">
        <span className="privacy-icon"><Shield size={17} /></span>
        <div>{isPreview ? 'Local preview' : 'Private guest board'}
          <small>{isPreview ? 'Saved in this browser' : 'Only you can see your tasks'}</small></div>
      </div>
    </aside>
  </>
}

function Overview({ tasks, today, loading }: { tasks: Task[]; today: Date; loading: boolean }) {
  const { total, completed, overdue, completion } = summarize(tasks, today)
  return <section className="overview" aria-label="Board summary">
    <div className="overview-stats">
      <div className="stat">
        <div className="stat-icon total"><ListChecks size={18} /></div>
        <strong>{loading ? '–' : total}</strong><span>Total tasks</span>
      </div>
      <div className="stat">
        <div className="stat-icon completed"><CircleCheck size={18} /></div>
        <strong>{loading ? '–' : completed}</strong><span>Completed</span>
      </div>
      <div className="stat">
        <div className="stat-icon overdue"><CircleAlert size={18} /></div>
        <strong>{loading ? '–' : overdue}</strong><span>Overdue</span>
      </div>
    </div>
    <div className="overview-progress">
      <div className="progress-title">Board progress <strong>{loading ? '–' : `${completion}%`}</strong></div>
      <progress max={100} value={loading ? undefined : completion} aria-label="Tasks completed" />
      <span>{loading ? 'Loading progress…' : `${completed} of ${total} tasks complete`}</span>
    </div>
  </section>
}

function getRepository() {
  try { return { client: createRepository(), problem: '' } }
  catch (failure) { return { client: null, problem: errorMessage(failure) } }
}

const repository = getRepository()

export function App() {
  const client = repository.client
  const [tasks, setTasks] = useState<Task[]>([])
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [loading, setLoading] = useState(Boolean(client))
  const [loadError, setLoadError] = useState(repository.problem)
  const [attempt, setAttempt] = useState(0)
  const [moving, setMoving] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notice, setNotice] = useState<{ message: string; error?: boolean } | null>(null)
  const pending = useRef(false)
  const today = useToday()

  useEffect(() => {
    if (!client) return
    let active = true
    void client.load().then((data) => { if (active) setTasks(data) })
      .catch((failure: unknown) => { if (active) setLoadError(errorMessage(failure)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [client, attempt])

  useEffect(() => {
    if (!notice || notice.error) return
    const timer = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const labels = boardLabels(tasks)
  const visible = filterTasks(tasks, filters)
  const hasFilters = Boolean(filters.search.trim() || filters.priority || filters.label)
  const locked = Boolean(loading || loadError || moving)
  const examplesAvailable = !locked && tasks.length === 0 && !hasFilters

  function addTask(status: Status = 'todo') {
    if (!locked) setEditor({ status })
  }

  function openTask(id: string) {
    const task = tasks.find((item) => item.id === id)
    if (task && !pending.current) setEditor({ task, status: task.status })
  }

  async function saveTask(input: TaskInput, repo: BoardRepository) {
    const task = editor?.task
    if (task) {
      const changes: Partial<TaskInput> = {}
      if (input.title !== task.title) changes.title = input.title
      if (input.description !== task.description) changes.description = input.description
      if (input.status !== task.status) changes.status = input.status
      if (input.priority !== task.priority) changes.priority = input.priority
      if (input.due_date !== task.due_date) changes.due_date = input.due_date
      if (JSON.stringify(input.labels) !== JSON.stringify(task.labels)) changes.labels = input.labels
      if (Object.keys(changes).length) {
        const saved = await repo.update(task.id, changes)
        setTasks((current) => current.map((item) => item.id === saved.id ? saved : item))
        setNotice({ message: 'Task updated' })
      }
    } else {
      const added = await repo.create([input])
      setTasks((current) => [...added, ...current])
      setNotice({ message: 'Task created' })
    }
    setEditor(null)
  }

  async function removeTask(repo: BoardRepository) {
    const task = editor?.task
    if (!task) return
    await repo.remove(task.id)
    setTasks((current) => current.filter((item) => item.id !== task.id))
    setEditor(null)
    setNotice({ message: 'Task deleted' })
  }

  async function moveTask(id: string, status: Status) {
    const task = tasks.find((item) => item.id === id)
    if (!task || !client || task.status === status || pending.current) return
    pending.current = true
    setMoving(true)
    setTasks((current) => current.map((item) => item.id === id ? { ...item, status } : item))
    try {
      const saved = await client.update(id, { status })
      setTasks((current) => current.map((item) => item.id === id ? saved : item))
      setNotice({ message: `Moved to ${statusLabel(status)}` })
    } catch (failure) {
      setTasks((current) => current.map((item) => item.id === id ? task : item))
      setNotice({ message: `Couldn’t move task. ${errorMessage(failure)}`, error: true })
    } finally {
      pending.current = false
      setMoving(false)
    }
  }

  async function loadExamples() {
    if (!client || pending.current) return
    pending.current = true
    setMoving(true)
    try {
      const examples = await client.create(exampleTasks())
      setTasks((current) => [...examples, ...current])
      setNotice({ message: 'Example tasks added' })
    } catch (failure) {
      setNotice({ message: errorMessage(failure), error: true })
    } finally {
      pending.current = false
      setMoving(false)
    }
  }

  function selectLabel(label: string) {
    setFilters((current) => ({ ...current, label }))
    setSidebarOpen(false)
  }

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to board</a>
    <Sidebar labels={labels} filters={filters} onFilter={selectLabel} open={sidebarOpen}
      close={() => setSidebarOpen(false)} onBoard={() => { setFilters(EMPTY_FILTERS); setSidebarOpen(false) }} />
    <div className="main-shell">
      <header className="topbar">
        <button className="icon-button nav-toggle" aria-expanded={sidebarOpen} aria-controls="sidebar" aria-label="Toggle navigation"
          type="button" onClick={() => setSidebarOpen(!sidebarOpen)}><Menu size={22} /></button>
        <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} aria-hidden="true" /><strong>Board</strong></div>
        <span className="session-pill"><span />{isPreview ? 'Local preview' : 'Guest workspace'}</span>
      </header>
      <main className="main" id="main">
        <div className="page-header">
          <h1>Task board</h1>
          <button type="button" className="button primary new-task" disabled={locked} onClick={() => addTask()}><Plus size={20} /> New task</button>
        </div>
        <Overview tasks={tasks} today={today} loading={loading || Boolean(loadError)} />
        {loadError && <div className="load-error" role="alert">
          <CircleAlert size={22} />
          <div><strong>Couldn’t open your board</strong><p>{loadError}</p></div>
          {client && <button type="button" className="button secondary" onClick={() => {
            setLoadError(''); setLoading(true); setAttempt((current) => current + 1)
          }}>Try again</button>}
        </div>}
        <section className="board-section" aria-labelledby="workflow-title">
          <div className="board-toolbar">
            <div className="workflow-heading"><h2 id="workflow-title">Workflow</h2>
              <span aria-live="polite">{loading || loadError ? '' : `${visible.length} ${visible.length === 1 ? 'task' : 'tasks'}`}</span></div>
            <div className="board-controls">
              <label className="search-field">
                <Search size={17} aria-hidden="true" /><span className="sr-only">Search tasks</span>
                <input type="search" placeholder="Search tasks…" value={filters.search} disabled={Boolean(loadError)}
                  onChange={(event) => setFilters({ ...filters, search: event.target.value })} />
              </label>
              <label className="filter-box"><ArrowDownUp size={15} aria-hidden="true" />
                <select aria-label="Filter by priority" value={filters.priority} disabled={Boolean(loadError)} onChange={(event) => {
                  setFilters({ ...filters, priority: event.target.value as Priority | '' })
                }}>
                  <option value="">Priority</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
                </select>
              </label>
              <label className="filter-box"><Tag size={15} aria-hidden="true" />
                <select aria-label="Filter by label" value={filters.label} disabled={!labels.length && !filters.label} onChange={(event) => selectLabel(event.target.value)}>
                  <option value="">Label</option>
                  {filters.label && !labels.includes(filters.label) && <option value={filters.label}>{filters.label}</option>}
                  {labels.map((label) => <option key={label} value={label}>{label}</option>)}
                </select>
              </label>
              {hasFilters && <button className="icon-button clear-filters" title="Clear filters" aria-label="Clear filters"
                type="button" onClick={() => setFilters(EMPTY_FILTERS)}><X size={17} /></button>}
            </div>
          </div>
          {loading && <span className="sr-only" role="status">Loading your board…</span>}
          {examplesAvailable && <div className="example-prompt">
            <Sparkles size={19} aria-hidden="true" />
            <p><strong>Start with an example board.</strong> Add sample tasks from a sports game project.</p>
            <button className="button secondary" type="button" onClick={() => void loadExamples()}>Load examples <ArrowRight size={16} /></button>
          </div>}
          <Board tasks={visible} today={today} onAdd={addTask} onOpen={openTask} onMove={(id, status) => void moveTask(id, status)}
            loading={loading} filtered={hasFilters} locked={locked} />
          <div className="board-footer">
            <div className="board-hint">Drag a task by its handle, or open it to change its status.</div>
            <div className="column-links" aria-label="Jump to a column">
              {COLUMNS.map((column) => <button key={column.id} type="button" title={column.label} aria-label={`Jump to ${column.label}`}
                onClick={() => document.getElementById(`column-${column.id}`)?.scrollIntoView({ block: 'nearest', inline: 'center' })}>
                <StatusIcon status={column.id} />
              </button>)}
            </div>
          </div>
        </section>
      </main>
    </div>
    {notice && <div className={`toast${notice.error ? ' error' : ''}`} role={notice.error ? 'alert' : 'status'}>
      {notice.error ? <CircleAlert size={19} /> : <Check size={19} />}<span>{notice.message}</span>
      <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={17} /></button>
    </div>}
    {editor && client && <TaskDialog task={editor.task} initialStatus={editor.status} labels={labels}
      repository={client} onSave={(input) => saveTask(input, client)} onRemove={() => removeTask(client)} onClose={() => setEditor(null)} />}
  </div>
}
