import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, rectIntersection,
  useDraggable, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import { CalendarDays, Circle, CircleCheck, CircleDashed, CircleDot, GripVertical, Plus } from 'lucide-react'
import { useState } from 'react'
import { COLUMNS, dueState, labelTone, shortDate, statusLabel, type Status, type Task } from './model'

const statusIcons = { todo: Circle, in_progress: CircleDot, in_review: CircleDashed, done: CircleCheck }

export function StatusIcon({ status }: { status: Status }) {
  const Icon = statusIcons[status]
  return <Icon size={19} strokeWidth={2} className={`status-icon ${status}`} aria-hidden="true" />
}

const keyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  if (!['ArrowRight', 'ArrowLeft'].includes(event.code)) return
  const current = context.over?.id ?? context.active?.data.current?.status
  const index = COLUMNS.findIndex((column) => column.id === current)
  const next = COLUMNS[index + (event.code === 'ArrowRight' ? 1 : -1)]
  const rect = next && context.droppableRects.get(next.id)
  const card = context.collisionRect
  if (!rect || !card) return
  event.preventDefault()
  return {
    x: rect.left + (rect.width - card.width) / 2,
    y: Math.min(Math.max(card.top, rect.top), rect.bottom - card.height),
  }
}

const detectColumn: CollisionDetection = (args) => (
  args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args)
)

function CardContent({ task, today }: { task: Task; today: Date }) {
  const urgency = dueState(task, today)
  const priorityText = { low: 'Low', normal: 'Normal', high: 'High' }[task.priority]
  return <>
    {task.labels.length > 0 && <span className="card-labels">
      {task.labels.map((label) => <span key={label} className={`tag ${labelTone(label)}`}>{label}</span>)}
    </span>}
    <span className="card-title">{task.title}</span>
    {task.description && <span className="card-description">{task.description}</span>}
    <span className="card-meta">
      <span className={`priority ${task.priority}`} title={`${priorityText} priority`}>
        <span className="priority-bars" aria-hidden="true"><i /><i /><i /></span>{priorityText}
      </span>
      {task.due_date && <span className={`due ${urgency}`} title={urgency === 'overdue' ? 'Overdue' : undefined}>
        <CalendarDays size={13} aria-hidden="true" />
        {urgency === 'today' ? 'Today' : shortDate(task.due_date)}
        {urgency === 'overdue' && <span className="sr-only">, overdue</span>}
      </span>}
    </span>
  </>
}

function TaskCard({ task, today, onOpen, locked }: {
  task: Task; today: Date; onOpen: (id: string) => void; locked: boolean
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: task.id, data: { status: task.status }, disabled: locked,
  })
  return <article ref={setNodeRef} className={`task-card${isDragging ? ' dragging' : ''}`}>
    <button className="card-body" type="button" onClick={() => onOpen(task.id)} aria-label={`Open ${task.title}`}>
      <CardContent task={task} today={today} />
    </button>
    <button className="drag-handle" ref={setActivatorNodeRef} disabled={locked}
      {...attributes} {...listeners} aria-label={`Drag ${task.title}`} title="Drag to move">
      <GripVertical size={17} />
    </button>
  </article>
}

function BoardColumn({ column, tasks, today, onAdd, onOpen, loading, filtered, locked }: {
  column: (typeof COLUMNS)[number]; tasks: Task[]; today: Date; onAdd: (status: Status) => void
  onOpen: (id: string) => void; loading: boolean; filtered: boolean; locked: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id, disabled: loading || locked })
  return <section className={`board-column ${column.id}${isOver ? ' drop-target' : ''}`}
    ref={setNodeRef} aria-labelledby={`column-${column.id}`}>
    <div className="column-header">
      <StatusIcon status={column.id} />
      <h3 id={`column-${column.id}`}>{column.label}</h3>
      {!loading && <span className="column-count">{tasks.length}</span>}
      <button className="icon-button column-plus" type="button" disabled={loading || locked}
        aria-label={`Add task to ${column.label}`} onClick={() => onAdd(column.id)}><Plus size={18} /></button>
    </div>
    <div className="column-tasks">
      {loading && <><div className="skeleton" /><div className="skeleton short" /></>}
      {!loading && tasks.map((task) => <TaskCard key={task.id} task={task} today={today} locked={locked} onOpen={onOpen} />)}
      {!loading && tasks.length === 0 && <p className="column-empty">{filtered ? 'No matching tasks' : column.empty}</p>}
      {!loading && <button className="column-add" type="button" disabled={locked} onClick={() => onAdd(column.id)}
        aria-label={`Add task in ${column.label}`}><Plus size={15} /> Add task</button>}
    </div>
  </section>
}

export function Board({ tasks, today, onAdd, onOpen, onMove, loading, filtered, locked }: {
  tasks: Task[]; today: Date; onAdd: (status: Status) => void; onOpen: (id: string) => void
  onMove: (id: string, status: Status) => void; loading: boolean; filtered: boolean; locked: boolean
}) {
  const [dragId, setDragId] = useState<string | null>(null)
  const active = tasks.find((task) => task.id === dragId)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  )

  function drop({ active, over }: DragEndEvent) {
    setDragId(null)
    const column = COLUMNS.find((item) => item.id === over?.id)
    if (column && column.id !== active.data.current?.status) onMove(String(active.id), column.id)
  }

  return <DndContext sensors={sensors} collisionDetection={detectColumn}
    onDragStart={({ active }) => setDragId(String(active.id))} onDragEnd={drop}
    onDragCancel={() => setDragId(null)}
    accessibility={{
      screenReaderInstructions: { draggable: 'Press space to pick up a task. Use left and right arrow keys to choose a column, then space to drop or escape to cancel.' },
      announcements: {
        onDragStart: ({ active }) => `Picked up ${tasks.find((task) => task.id === active.id)?.title ?? 'task'}.`,
        onDragOver: ({ over }) => over ? `Over ${statusLabel(over.id as Status)}.` : 'Outside a column.',
        onDragEnd: ({ over }) => over ? `Dropped in ${statusLabel(over.id as Status)}.` : 'Task returned to its column.',
        onDragCancel: () => 'Move cancelled.',
      },
    }}>
    <div className="board-scroll">
      <div className="board-grid" aria-label="Task board" aria-busy={loading}>
        {COLUMNS.map((column) => <BoardColumn key={column.id} column={column}
          tasks={tasks.filter((task) => task.status === column.id)} today={today}
          onOpen={onOpen} onAdd={onAdd} loading={loading} filtered={filtered} locked={locked} />)}
      </div>
    </div>
    <DragOverlay dropAnimation={null}>
      {active && <article className="task-card overlay"><div className="card-body">
        <CardContent task={active} today={today} />
      </div></article>}
    </DragOverlay>
  </DndContext>
}
