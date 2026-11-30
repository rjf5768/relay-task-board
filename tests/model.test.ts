import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardLabels, dateFromToday, dueState, filterTasks, parseLabels, summarize, type Task } from '../src/model.ts'

const today = new Date(2026, 10, 30, 23, 59)
const work: Task = {
  id: '1', user_id: 'guest', created_at: '2026-11-30T17:00:00Z',
  title: 'Prototype scoreboard', description: 'Player flow', priority: 'high',
  due_date: '2026-11-29', status: 'todo', labels: ['Engineering', 'Design'],
}
const completed: Task = {
  ...work, id: '2', title: 'Write warm-up copy',
  priority: 'low', status: 'done', labels: ['design', 'Content'],
}

test('due dates use the calendar day, including month and year boundaries', () => {
  assert.equal(dateFromToday(3, today), '2026-12-03')
  assert.equal(dueState(work, today), 'overdue')
  assert.equal(dueState({ ...work, due_date: '2026-11-30' }, today), 'today')
  assert.equal(dueState({ ...work, due_date: '2026-12-03' }, today), 'soon')
  assert.equal(dueState({ ...work, due_date: '2026-12-04' }, today), 'neutral')
  assert.equal(dueState(completed, today), 'neutral')
})

test('summary excludes completed tasks from overdue totals', () => {
  assert.deepEqual(summarize([work, completed], today), { total: 2, completed: 1, overdue: 1, completion: 50 })
  assert.deepEqual(summarize([], today), { total: 0, completed: 0, overdue: 0, completion: 0 })
})

test('title, priority, and case-insensitive label filters combine', () => {
  assert.deepEqual(filterTasks([work, completed], { search: ' SCORE ', priority: 'high', label: 'design' }), [work])
  assert.deepEqual(filterTasks([work, completed], { search: 'Player flow', priority: '', label: '' }), [])
  assert.deepEqual(filterTasks([work, completed], { search: '', priority: 'low', label: 'ENGINEERING' }), [])
})

test('custom labels are trimmed and reuse existing capitalization', () => {
  const labels = boardLabels([work, completed])
  assert.deepEqual(labels, ['Content', 'Design', 'Engineering'])
  assert.deepEqual(parseLabels(' design, Bug, bug, , engineering ,, ', labels), ['Design', 'Bug', 'Engineering'])
})
