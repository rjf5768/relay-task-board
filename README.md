# Relay

Relay is a personal Kanban board for planning work across To Do, In Progress, In Review, and Done. React and TypeScript render the board, dnd-kit handles pointer and keyboard movement, and Supabase provides guest authentication and persistent storage.

## Run locally

Use Node.js 22.12 or newer and a Supabase project.

1. Enable anonymous sign-ins in the project's Authentication settings.
2. Open the SQL Editor and run [the migration](supabase/migrations/202611300001_relay.sql) once.
3. Copy `.env.example` to `.env.local`. Set the project URL and its public publishable key.
4. Install dependencies and start Vite.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The app creates a guest session on the first visit. Use **Load examples** on an empty board if you want a set of sports game tasks to try.

For an offline development preview with sample tasks, run `VITE_LOCAL_PREVIEW=true npm run dev`. The preview stores data in the browser. Production builds always use Supabase.

## Use the board

- Select **New task** or a column's add button. Provide a title and optionally a description, priority, due date, and comma-separated labels.
- Move a task with its drag handle. For keyboard movement, focus the handle, press Space, use the left and right arrow keys, then press Space to drop. The task editor also has a status selector.
- Open a card to edit it, view change history, or write comments. Activity is recorded on the server for task creation, status changes, and edits.
- Search by title or combine the priority and label filters. The summary shows totals across the board. Due dates use the browser's calendar day and flag incomplete tasks due within three days or overdue.

## Data and security

The [SQL migration](supabase/migrations/202611300001_relay.sql) contains all three tables, constraints, indexes, RLS policies, and the activity trigger. Supabase assigns the owner from the guest JWT. RLS restricts reads and writes by owner. Composite foreign keys tie comments and activity to tasks owned by the same guest. The frontend uses the project's public key and the current guest's token.

## Verify

```sh
npm test
npm run build
```

Run [the RLS checks](supabase/tests/board_rls.sql) in a development project's SQL Editor after the migration. The script verifies that two guests can create and manage their own data, tests cross-guest isolation, and rolls back its fixtures.

## Deploy

The GitHub Actions workflow deploys `dist` to GitHub Pages. Set GitHub Actions as the Pages source, add repository variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, then run **Deploy Relay** from Actions. A static host can also build the app with `npm run build` and the same configuration prefixed with `VITE_`.

## Tradeoffs

Guest sessions stay with the browser profile. Clearing that profile's storage or visiting from a different device creates a new board. Status changes update after the drop and roll back on write failure. Changes in a second tab appear after reload. A future iteration could add account recovery, multi-tab synchronization, and CAPTCHA for broader public use.
