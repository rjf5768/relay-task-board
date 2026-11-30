import { dateFromToday, type TaskInput } from './model'

export function exampleTasks(): TaskInput[] {
  return [
    {
      title: 'Sketch the first-time player flow',
      description: 'Map the first three screens a new player sees before the opening drill.',
      labels: ['Design'], status: 'todo', priority: 'high', due_date: dateFromToday(2),
    },
    {
      title: 'Write the warm-up instructions',
      description: 'Keep each step short enough to read between plays.',
      labels: ['Content'], status: 'todo', priority: 'normal', due_date: dateFromToday(7),
    },
    {
      title: 'Prototype the practice scoreboard',
      description: 'Show the score, active round, and one clear action after every play.',
      labels: ['Engineering'], status: 'in_progress', priority: 'high', due_date: dateFromToday(-1),
    },
    {
      title: 'Plan a beginner playtest',
      description: 'Recruit three first-time players and draft a short observation guide.',
      labels: ['Research'], status: 'in_progress', priority: 'normal', due_date: dateFromToday(3),
    },
    {
      title: 'Review the court markings',
      description: 'Check that the boundaries stay readable on smaller screens.',
      labels: ['Design'], status: 'in_review', priority: 'normal', due_date: dateFromToday(0),
    },
    {
      title: 'Choose the opening drill',
      description: 'Start with a two-player passing exercise and add a solo variation.',
      labels: ['Content'], status: 'done', priority: 'low', due_date: null,
    },
    {
      title: 'Summarize player interviews',
      description: 'Capture the rules players found hardest to learn for the next prototype.',
      labels: ['Research'], status: 'done', priority: 'normal', due_date: null,
    },
  ]
}
