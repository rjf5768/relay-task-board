import { Activity as ActivityIcon, CircleAlert, Clock3, MessageSquare, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { COLUMNS, fullTimestamp, parseLabels, statusLabel, type Comment, type Priority, type Status, type Task, type TaskInput } from './model'
import { errorMessage, type BoardRepository } from './repository'

type TaskDetails = Awaited<ReturnType<BoardRepository['details']>>

interface TaskDialogProps {
  task?: Task
  initialStatus: Status
  labels: string[]
  repository: BoardRepository
  onSave: (input: TaskInput) => Promise<void>
  onRemove: () => Promise<void>
  onClose: () => void
}

function activityText(entry: TaskDetails['activity'][number]) {
  if (entry.kind === 'moved') {
    return `Moved from ${statusLabel(entry.from_status)} to ${statusLabel(entry.to_status)}`
  }
  if (entry.kind === 'edited') return 'Updated task details'
  return 'Created this task'
}

export function TaskDialog({ task, initialStatus, labels, repository, onSave, onRemove, onClose }: TaskDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [status, setStatus] = useState<Status>(task?.status ?? initialStatus)
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'normal')
  const [dueDate, setDueDate] = useState(task?.due_date ?? '')
  const [labelText, setLabelText] = useState(task?.labels.join(', ') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [tab, setTab] = useState<'comments' | 'activity'>('comments')
  const [details, setDetails] = useState<TaskDetails | null>(null)
  const [detailsError, setDetailsError] = useState('')
  const [detailsAttempt, setDetailsAttempt] = useState(0)
  const [body, setBody] = useState('')

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  const taskId = task?.id
  useEffect(() => {
    if (!taskId) return
    let active = true
    repository.details(taskId).then((result) => {
      if (active) setDetails(result)
    }).catch((failure: unknown) => {
      if (active) setDetailsError(errorMessage(failure))
    })
    return () => { active = false }
  }, [repository, taskId, detailsAttempt])

  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanTitle = title.trim()
    const parsedLabels = parseLabels(labelText, labels)
    if (!cleanTitle) {
      setError('Enter a task title.')
      return
    }
    if (parsedLabels.length > 8 || parsedLabels.some((label) => label.length > 24)) {
      setError('Use up to 8 labels with 24 characters each.')
      return
    }
    void perform(() => onSave({
      title: cleanTitle, description: description.trim(), status, priority,
      due_date: dueDate || null, labels: parsedLabels,
    }))
  }

  function postComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!taskId || !body.trim() || !details) return
    void perform(async () => {
      const comment = await repository.comment(taskId, body.trim())
      setDetails({ ...details, comments: [...details.comments, comment] })
      setBody('')
    })
  }

  return <dialog ref={dialog} className={`task-dialog ${task ? 'task-drawer' : 'task-modal'}`}
    aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <div className="dialog-shell">
      <div className="dialog-header">
        <h2 id={titleId}>{task ? 'Task details' : 'New task'}</h2>
        <button className="icon-button" type="button" aria-label="Close task editor" disabled={busy} onClick={onClose}><X size={21} /></button>
      </div>
      <div className="dialog-scroll">
        {error && <p className="inline-error" role="alert"><CircleAlert size={17} />{error}</p>}
        <form className="task-form" onSubmit={save}>
          <fieldset disabled={busy}>
            <label>Title
              <input autoFocus required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)}
                placeholder="What needs to be done?" />
            </label>
            <label>Description
              <textarea rows={3} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)}
                placeholder="Add context or next steps" />
            </label>
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor={`${titleId}-status`}>Status</label>
                <select id={`${titleId}-status`} value={status} onChange={(event) => setStatus(event.target.value as Status)}>
                  {COLUMNS.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor={`${titleId}-priority`}>Priority</label>
                <select id={`${titleId}-priority`} value={priority} onChange={(event) => setPriority(event.target.value as Priority)}>
                  <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option>
                </select>
              </div>
            </div>
            <label>Due date
              <input type="date" value={dueDate} max="9999-12-31" onChange={(event) => setDueDate(event.target.value)} />
            </label>
            <div className="form-field">
              <label htmlFor={`${titleId}-label-input`}>Labels</label>
              <input id={`${titleId}-label-input`} value={labelText} maxLength={225} placeholder="Design, Research" aria-describedby={`${titleId}-labels`}
                onChange={(event) => setLabelText(event.target.value)} />
              <span id={`${titleId}-labels`} className="field-hint">Separate labels with commas.</span>
            </div>
            {labels.length > 0 && <div className="label-suggestions" aria-label="Existing labels">
              {labels.filter((label) => !parseLabels(labelText, labels).includes(label)).map((label) =>
                <button className="suggestion" type="button" key={label} onClick={() => {
                  setLabelText([...parseLabels(labelText, labels), label].join(', '))
                }}>+ {label}</button>)}
            </div>}
          </fieldset>
          <div className="form-actions">
            {task && <button className="icon-button delete-button" aria-label="Delete task" title="Delete task" type="button"
              disabled={busy} onClick={() => setConfirmDelete(!confirmDelete)}><Trash2 size={18} /></button>}
            <button className="button secondary" type="button" onClick={onClose} disabled={busy}>Cancel</button>
            <button className="button primary" type="submit" disabled={busy}>{busy ? 'Saving…' : task ? 'Save changes' : 'Create task'}</button>
          </div>
          {confirmDelete && <div className="delete-confirm" role="group" aria-label="Confirm task deletion">
            <p>Delete this task and its comments and activity?</p>
            <button type="button" className="button danger" disabled={busy} onClick={() => void perform(onRemove)}>Confirm delete</button>
          </div>}
        </form>
        {task && <section className="task-history" aria-label="Task history">
          <div className="history-tabs">
            <button type="button" aria-pressed={tab === 'comments'} onClick={() => setTab('comments')}>
              <MessageSquare size={16} /> Comments{details ? ` (${details.comments.length})` : ''}
            </button>
            <button type="button" aria-pressed={tab === 'activity'} onClick={() => setTab('activity')}>
              <ActivityIcon size={16} /> Activity
            </button>
          </div>
          {detailsError && <div className="detail-error">
            <p role="alert">{detailsError}</p>
            <button className="button secondary" type="button" onClick={() => {
              setDetailsError('')
              setDetailsAttempt((current) => current + 1)
            }}>Retry</button>
          </div>}
          {!details && !detailsError && <p role="status" className="muted">Loading task history…</p>}
          {details && tab === 'comments' && <>
            {details.comments.length === 0
              ? <p className="muted">No comments yet.</p>
              : <ul className="comments">{details.comments.map((comment: Comment) =>
                <li key={comment.id}><time dateTime={comment.created_at}>{fullTimestamp(comment.created_at)}</time><p>{comment.body}</p></li>)}</ul>}
            <form className="comment-form" onSubmit={postComment}>
              <label htmlFor={`${titleId}-comment`} className="sr-only">Write a comment</label>
              <textarea id={`${titleId}-comment`} maxLength={1500} rows={2} value={body}
                onChange={(event) => setBody(event.target.value)} placeholder="Write a comment…" />
              <button className="button secondary" type="submit" disabled={busy || !body.trim()}>Post comment</button>
            </form>
          </>}
          {details && tab === 'activity' && (details.activity.length === 0
            ? <p className="muted">No recorded activity yet.</p>
            : <ol className="activity-list">{details.activity.map((entry) => <li key={entry.id}>
              <span className="activity-icon"><Clock3 size={15} /></span>
              <div><span>{activityText(entry)}</span><time dateTime={entry.created_at}>{fullTimestamp(entry.created_at)}</time></div>
            </li>)}</ol>)}
        </section>}
      </div>
    </div>
  </dialog>
}
