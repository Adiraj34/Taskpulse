# TaskPulse

A team task manager built around an activity log instead of around a board.

Most task managers I've seen treat history as a sidebar — TaskPulse stores every meaningful change as an immutable event and uses that table as the source of truth for the dashboard, the project feed, and the comment thread on each task. Comments aren't a separate table; they're events of kind `task.commented`. Status changes, assignments, deadline shifts — all events.

It also has the things you'd expect from a task manager: signup/login, teams with leads and members, projects, tasks with priorities and due dates, status with controlled transitions, plus role-based permissions, an at-risk flag, charts on the dashboard, search/filters, and shareable invite links.

## What makes it not generic

Some specific decisions, in case you're reading the code:

- **The events table is load-bearing.** `task.created`, `task.assigned`, `task.status`, `task.due_changed`, `task.commented`, `task.priority`, `task.deleted`. The dashboard pulse, the project activity feed, and the task comment thread all read from the same table. Adding a new event kind costs one line of code.
- **Status transitions aren't free-form.** You can't drag a `done` task back to `todo`. Reopens go through `review`. The graph is small and deliberate (`server/src/lib/taskRules.js`); the UI hides invalid options and the server enforces the rule again so a curl call can't bypass it.
- **Roles are per-team, not global.** A user can be an `admin` on one team and a plain `member` on another. Every permission check reads the membership row.
- **Risk is computed, not stored.** Tasks are bucketed into `overdue` / `at_risk` / `soon` / `on_track` based on `due_at`, current time, and status. No background job — it just stays accurate as time passes.
- **Members can only change status of their own tasks.** Leads can change anything. This catches the common UX mistake where someone marks someone else's task done.
- **Invite links over email.** No SMTP setup, no deliverability story. An admin generates a token, copies the URL, sends it however they want. Tokens have expiry and a usage cap.

## Stack

- **Backend:** Node 22+ (uses the built-in `node:sqlite` — no native compile, no `better-sqlite3` prebuild fetch). Express. JWT in an httpOnly cookie. Bcrypt for passwords.
- **Frontend:** React 18 + Vite + React Router. No UI library, no state manager, no chart library. The donut and sparkline on the dashboard are hand-rolled inline SVG.
- **Deploy:** Railway, single service. Express serves the built React from `client/build` in production — no separate frontend host, no CORS dance.

SQLite (built-in to Node) was a deliberate pick over Postgres for this scope. Removes a whole class of deploy pain (no connection strings, no add-on, no migrations to run on first boot). Trade-off: it doesn't handle high write concurrency, but that's not what a team task manager needs. On Railway, mount a volume so the file survives redeploys.

## Features

**Auth.** Signup, login, logout, persisted via httpOnly cookie (not localStorage — XSS hardening).

**Teams.** Create teams, add members directly by email (if they're already signed up), or generate shareable invite links with configurable expiry and use cap.

**Projects.** Admin-only creation. Each project belongs to one team. Listing shows open/total task counts at a glance.

**Tasks.** Title, notes, priority (P1–P4), assignee, due date. Status with enforced transitions. Comments (live in the task modal as a thread).

**Dashboard.** Three KPI tiles (overdue, at-risk, in-flight). A donut chart of status mix across your teams. A 7-day activity sparkline. Your open work, with text search and filter chips (all / overdue / at-risk / soon). The cross-team "pulse" feed showing recent events.

**Deadline alerts.** A red banner when you have overdue work, an amber banner when you have at-risk work, on both the dashboard and individual project pages.

**Role-based visibility.**
- Anyone can see projects/tasks in teams they're members of.
- Only leads can create projects, reassign tasks, and delete tasks.
- Members can only assign new tasks to themselves; only leads can assign to others.
- Members can only change the status of tasks assigned to them.

**Activity log.** Every meaningful action writes a row. Renders chronologically on each project page and as a cross-team "pulse" on the dashboard. Comment events show their body inline.

## Running locally

You need Node 22+ (the project uses `node:sqlite`, which lands stable in Node 22.5+).

```bash
git clone <your repo>
cd taskpulse

# Install everything (server + client)
npm run install:all

# Start the API on port 3000
npm run dev:server

# In another terminal, start the React dev server on 5173 (proxies /api to 3000)
npm run dev:client
```

Open <http://localhost:5173>. Sign up. Make a team. Add a project. Add some tasks.

To exercise the role rules, sign up a second account in incognito, generate an invite link from the Team page (admin view), paste the link into the incognito window, and accept. Now reassign a task or try to delete one as the member — you'll get the right denials.

## API surface

All routes under `/api`. Session lives in an httpOnly cookie set on signup/login.

```
POST   /api/auth/signup            { email, password, display_name }
POST   /api/auth/login             { email, password }
POST   /api/auth/logout
GET    /api/auth/me

GET    /api/teams                              → teams I'm in
POST   /api/teams                              { name }
GET    /api/teams/:teamId/members
POST   /api/teams/:teamId/members              { email, role }            (admin only)
GET    /api/teams/:teamId/invites                                          (admin only)
POST   /api/teams/:teamId/invites              { role, days_valid, max_uses }   (admin only)
DELETE /api/teams/:teamId/invites/:inviteId                                (admin only)
GET    /api/teams/invites/:token               → preview the invite
POST   /api/teams/invites/:token/accept        → join the team

GET    /api/projects/team/:teamId
POST   /api/projects/team/:teamId              { name, blurb }            (admin only)
GET    /api/projects/:projectId                → project + tasks + recent feed

POST   /api/tasks                              { project_id, title, ... }
PATCH  /api/tasks/:id                          partial updates; status moves are validated
DELETE /api/tasks/:id                                                      (admin only)
GET    /api/tasks/:id/feed                     → events for this task
POST   /api/tasks/:id/comments                 { body }

GET    /api/dashboard                          → my open tasks + status mix + 7-day activity + cross-team feed
```

`PATCH /api/tasks/:id` is intentionally permissive — send only the fields you're changing. The server compares each one against the current row and writes events only for fields that actually changed.

## Database schema

Seven tables. See `server/src/db/schema.sql` for the canonical version.

| table | purpose |
|---|---|
| `users` | accounts |
| `teams` | a team groups people and projects |
| `memberships` | per-team role (`admin` or `member`); a user can have different roles in different teams |
| `invite_tokens` | shareable invite codes with expiry and usage cap |
| `projects` | scoped to one team |
| `tasks` | the actual work; status with `CHECK` constraint |
| `events` | the audit log; comments live here too as `task.commented` events |

The interesting bits:

- `tasks.status` has a `CHECK` constraint, so even a buggy migration can't insert garbage
- `events.payload` is a JSON string; the shape varies per `kind`. We deliberately didn't normalize this — a join table per event kind would be more code for no read-side benefit
- A partial index on `tasks(due_at) WHERE status != 'done'` keeps the open-work query fast as the `done` pile grows
- Email column is `COLLATE NOCASE` so `Priya@demo.com` and `priya@demo.com` are the same account

## Deploying to Railway

1. Push to GitHub.
2. On <https://railway.com>, click **New Project → Deploy from GitHub repo** and pick the repo.
3. Railway auto-detects Node from the root `package.json`. The `railway.json` in the repo overrides the build/start commands to build the client first.
4. **Add a volume.** In the service settings → Volumes, mount one at `/data`. Without this, the SQLite file gets wiped on every redeploy.
5. **Set environment variables** in the service settings:
   - `JWT_SECRET` — long random string. Run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` to generate one.
   - `PORT=5000` for local parity; Railway will override it at runtime.
   - `DB_PATH=/data/taskpulse.db`
   - `NODE_ENV=production`
   - This app uses SQLite, so there is no `MONGO_URI` setting.
6. In **Settings → Networking**, click **Generate Domain** to get a public URL.
7. The healthcheck at `/api/health` is wired up via `railway.json`.

That's the deploy. First request creates the schema; signup works immediately.

> **Note:** Railway no longer has a permanent free tier — you'll be on trial credit. Plenty for a demo and screenshots.

## Development notes

**Why Node 22's built-in SQLite?**  Older versions of this project used `better-sqlite3`, which is a great library but requires native compilation. On Railway that means waiting for the prebuild fetch or compiling from source on every deploy. Node 22 ships SQLite in core (`require('node:sqlite')`), so the deploy is just JS — no `node-gyp`, no native binaries, no surprise build failures. The API surface is close to better-sqlite3's, just with `BEGIN`/`COMMIT` instead of `db.transaction()`.

**Why no Tailwind / no UI library?**  Hand-rolled CSS at deadline pace usually looks rough, but a UI library (shadcn, MUI, Chakra) makes a project look like every other student project. The middle path: one stylesheet with deliberate design tokens and a consistent visual identity (Fraunces serif headings, Inter Tight body, lime accent on a paper-cream background).

## What's not here, deliberately

- **No real email delivery.** Direct add-by-email works only for users who've already signed up; for everyone else there are invite links. Real email needs SMTP credentials, deliverability monitoring, etc. — out of scope.
- **No password reset.** Same reason.
- **No real-time updates.** The feed re-fetches on navigation. WebSockets would double the deployment complexity. The "next step" if you wanted to add it would be Server-Sent Events on the project page.
- **No file attachments on tasks.** Nontrivial — needs a blob store. Comments cover most of the daily use case.

## Layout

```
taskpulse/
├── server/
│   ├── src/
│   │   ├── db/
│   │   │   ├── index.js         node:sqlite handle, applies schema on boot
│   │   │   └── schema.sql
│   │   ├── lib/taskRules.js     status transitions + risk scoring
│   │   ├── middleware/auth.js   JWT cookie + role guards
│   │   ├── routes/              auth, teams, projects, tasks, dashboard
│   │   └── index.js             Express setup; serves /api and static client
│   └── package.json
├── client/
│   ├── src/
│   │   ├── lib/                 api wrapper, auth context
│   │   ├── pages/               Auth, Dashboard, Teams, Team, Project, Join
│   │   ├── components/          Shell, TaskModal, charts, eventCopy
│   │   ├── App.jsx, main.jsx
│   │   └── styles.css
│   ├── public/favicon.svg
│   └── package.json
├── railway.json
├── package.json                 build + start orchestration
├── DEMO_SCRIPT.md
└── README.md
```
