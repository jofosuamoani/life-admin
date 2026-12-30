# Life Admin

A personal life-management dashboard. Users sign up, log in, and manage their
own tasks across life categories (Career, Money, Health, Home, Car, Documents, Personal).

- **Frontend:** React 19 + TypeScript + Vite (`client/`)
- **Backend:** Node.js + Express 5 + TypeScript (`server/`)
- **Database:** SQLite, using Node's built-in `node:sqlite` (no native build step)
- **Shared:** domain types and zod validation used by both sides (`shared/`)
- **Auth:** email + password (scrypt-hashed), server-side sessions in an HttpOnly cookie
- **Reminders:** daily summary by Web Push (`web-push`), installable as a Home Screen app

See [BACKLOG.md](BACKLOG.md) for decisions made so far and what's planned or deferred.

## Requirements

- Node.js **22.13 or newer** (Node 24 recommended), which includes `node:sqlite`
- npm 10+

## Running locally

From the project root:

```bash
npm install        # installs all workspaces (shared, server, client)
npm run dev        # starts the API and the web app together
```

Then open **http://localhost:5173**. You'll land on the login page.

To run the two halves in separate terminals:

```bash
# Terminal 1 — API on http://localhost:4000
npm run dev:server

# Terminal 2 — web app on http://localhost:5173 (proxies /api → :4000)
npm run dev:client
```

### Demo account (development only)

In development the server makes sure this account exists and has example tasks:

- **Email:** `demo@lifeadmin.local`
- **Password:** `lifeadmin-demo`

It is never created when `NODE_ENV=production`, and you can turn it off with
`SEED_DEMO_DATA=false`. New accounts you create start empty.

To wipe everything (all users, sessions, tasks) and re-create the demo account:

```bash
npm run db:reset
```

Other scripts: `npm run typecheck` (all packages), `npm run build` (web app → `client/dist`,
server → `server/dist`) and `npm start` (runs the built server).

To try the production build locally (one server on :4000 serving the app and the API):

```bash
npm run build
NODE_ENV=production CLIENT_ORIGIN=http://localhost:4000 SIGNUP_OPEN=true \
  DATABASE_PATH=/tmp/life-admin-prod.db npm start
```

> Node prints `ExperimentalWarning: SQLite is an experimental feature`. That's
> expected and harmless.

### Configuration (optional env vars, server)

| Variable         | Default                         | Notes |
| ---------------- | ------------------------------- | ----- |
| `PORT`           | `4000`                          | |
| `DATABASE_PATH`  | `server/data/life-admin.db`     | |
| `CLIENT_ORIGIN`  | `http://localhost:5173`         | The site's public origin: CORS + allowed `Origin` for writes. **Required in production**, and must be `https://` (except localhost). |
| `NODE_ENV`       | (unset)                         | `production`: Secure `__Host-` cookie, HSTS, serves the built app, nightly backups, no demo account, sign-ups closed unless configured |
| `SEED_DEMO_DATA` | `true` (dev only)               | `false` to skip the demo account |
| `SECURE_COOKIES` | `true` in production            | Force the cookie `Secure` flag on/off |
| `TRUST_PROXY`    | (unset: off)                    | Set when behind a reverse proxy so rate limits see real client IPs: a hop count (`1`) or proxy addresses (`loopback`, `10.0.0.0/8`). `true` is refused as unsafe. |
| `SIGNUP_ALLOWED_EMAILS` | (unset)                  | Comma-separated emails allowed to sign up (invite-only). |
| `SIGNUP_OPEN`    | open in dev, closed in production | `true` lets anyone sign up. Ignored when `SIGNUP_ALLOWED_EMAILS` is set. |
| `SERVE_CLIENT`   | `true` in production            | Serve `client/dist` from the API server (one origin). |
| `BACKUPS`        | `true` in production            | Nightly database snapshot (SQLite online backup). |
| `BACKUP_DIR`     | `<database dir>/backups`        | |
| `BACKUP_KEEP`    | `14`                            | Snapshots to keep; older ones are deleted. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | dev: generated into `server/data/vapid-dev-keys.json` | Push notification keys (`npm run push:keys`). **Production: set both as secrets**, or push is off. Changing them invalidates every browser's subscription. |
| `VAPID_SUBJECT`  | the site's origin               | Contact for the push services: an `https://` URL or `mailto:` address. |
| `NOTIFICATIONS`  | `true`                          | `false` stops the reminder scheduler (API still works). |
| `PUSH_ALLOW_ANY_ENDPOINT` | `false`                | Testing only: accept push endpoints on any https host (e.g. a local fake push service). Ignored in production. |

## Authentication

- **Passwords** are hashed with scrypt (N=2¹⁷, r=8, p=1, random 16-byte salt) using
  Node's built-in `crypto`. Plaintext passwords are never stored or logged.
- **Sessions:** on login or signup the server generates a random 256-bit token, stores
  its **SHA-256 hash** in the `sessions` table, and sends the raw token in a cookie named
  `la_session` with the `HttpOnly` and `SameSite=Lax` flags. In production it's
  `__Host-la_session`, and also `Secure`.
  Sessions last 30 days and are extended on use once past halfway, but never beyond
  **90 days after login**, at which point the user must log in again. Logout deletes the
  session row, so the token stops working immediately.
- **Authorization:** every `/api/tasks` route requires a valid session. The user id
  always comes from the session, never from the request, and every SQL statement is
  scoped with `user_id = ?`. Another user's task returns `404`, the same as a task that
  doesn't exist.
- **CSRF:** the `SameSite=Lax` cookie, plus a server check that rejects
  state-changing requests whose `Origin` header isn't the app's.
- **Brute force:** login allows 5 failed attempts per **IP + email** and 50 per IP every
  15 minutes (successful logins don't count). Signup allows 10 attempts per IP per hour. Login failures always say "Invalid email or password" and take the
  same time whether or not the email exists.
- **Account settings** (Account page):
  - Changing your name needs no password.
  - Changing your email, changing your password, and deleting your account all need your
    current password. Failed attempts are limited to 10 per account per 15 minutes. A wrong
    password here returns a `400` on that field, not a `401`, so the app doesn't log you out.
  - **Changing your password** logs out every other device and gives this one a new session
    token.
  - **Devices:** lists each logged-in browser (e.g. "Chrome on macOS") with when it was last
    active. You can log out one device, or all other devices. Only the browser's User-Agent
    string is stored, never IP addresses.
  - **Forgotten password:** no self-service reset yet (it needs email). The owner sets a new
    one with a server command (see Deploying → Forgotten password).
  - **Deleting your account** removes the user, their tasks, sessions and notification
    settings.

## Notifications

- **What's sent:** one **daily summary** per user, at a time they choose (default 8:00 AM in
  their time zone): tasks due today (listed), plus how many are overdue and due tomorrow.
  On days with nothing overdue, due today or due tomorrow, it says "Nothing due today".
  Settings are on the **Settings** page.
- **How:** standard Web Push, which works in Chrome, Edge, Firefox and Safari on desktop and
  Android. **iPhone/iPad** (iOS 16.4+) only allows it from the Home Screen app, so Settings
  shows a step-by-step "Add to Home Screen" guide there. Messages are end-to-end encrypted
  to the browser and signed with the server's VAPID key.
- **Installing the app:** where the browser offers it (Chrome and Edge on Android and desktop),
  Settings shows an **Install app** button that opens the browser's own install dialog. It's
  optional: on Android, push works from a normal tab. Safari and Firefox don't offer this, so
  the card is hidden there (iPhone gets the guide instead).
- **Per device:** notifications are turned on per browser and tied to that login, so logging
  a device out (or the session ending) stops them there. The Account page's Devices list shows
  a bell on devices that get them.
- **Scheduler:** runs inside the server every minute. A sent-log table makes sure a summary is
  sent at most once per user per local day, even across restarts and deploys. If the server
  was down at the chosen time, the summary still goes out up to 2 hours late, otherwise
  that day is skipped. **The server must stay running**, which is why `fly.toml` keeps one
  machine always on.
- **Safety:** the server only sends to the browsers' push services (Google, Mozilla, Apple,
  Microsoft), so a crafted subscription can't make it call other hosts. Test notifications are
  limited to 5 per 10 minutes; at most 20 subscribed browsers per account. Dead
  subscriptions are deleted when a push service reports them gone.

## REST API

| Method | Path                | Auth | Description |
| ------ | ------------------- | ---- | ----------- |
| GET    | `/api/health`       | –    | Health check |
| POST   | `/api/auth/signup`  | –    | `{ name, email, password }` → 201 user, sets cookie |
| POST   | `/api/auth/login`   | –    | `{ email, password }` → 200 user, sets cookie |
| POST   | `/api/auth/logout`  | –    | Revokes the session, clears the cookie → 204 |
| GET    | `/api/auth/me`      | ✔    | Current user, or 401 |
| PATCH  | `/api/auth/me`      | ✔    | `{ name?, email?, currentPassword? }` (password required to change the email) → user |
| DELETE | `/api/auth/me`      | ✔    | `{ password }` → 204. Deletes the account, its tasks and sessions |
| POST   | `/api/auth/tour`    | ✔    | Marks the welcome tour as finished or skipped (user's `tourDone` becomes true) → 204 |
| PUT    | `/api/auth/password`| ✔    | `{ currentPassword, newPassword }` → `{ otherSessionsEnded }`, sets a new cookie |
| GET    | `/api/auth/sessions`| ✔    | Logged-in devices: `[{ id, device, current, createdAt, lastActiveAt, notifications }]` |
| DELETE | `/api/auth/sessions`| ✔    | Log out all other devices → `{ ended }` |
| DELETE | `/api/auth/sessions/:id` | ✔ | Log out one other device → 204 |
| GET    | `/api/notifications` | ✔   | `{ settings: { timezone, dailySummary, dailySummaryTime }, push: { configured, publicKey, thisDevice, otherDevices } }` |
| PATCH  | `/api/notifications/settings` | ✔ | `{ timezone?, dailySummary?, dailySummaryTime? }` → settings |
| PUT    | `/api/notifications/push` | ✔ | Browser `PushSubscription` JSON `{ endpoint, keys: { p256dh, auth } }` → 204 (this device on) |
| DELETE | `/api/notifications/push` | ✔ | This device off → 204 |
| POST   | `/api/notifications/test` | ✔ | Test notification to this device → `{ sent }` |
| GET    | `/api/tasks`        | ✔    | Your tasks. Query: `status=all\|open\|completed`, `category=Money` |
| GET    | `/api/tasks/:id`    | ✔    | One of your tasks (404 otherwise) |
| POST   | `/api/tasks`        | ✔    | `{ title, category, dueDate?, priority?, completed?, notes?, repeat? }`. `repeat` is `none` (default), `weekly`, `monthly`, `quarterly`, `half-yearly` or `yearly`, and needs a `dueDate` |
| PATCH  | `/api/tasks/:id`    | ✔    | Partial update, e.g. `{ "completed": true }`. Completing a repeating task also creates the next one; reopening it removes that again (if still open) |
| DELETE | `/api/tasks/:id`    | ✔    | 204 |

Errors are JSON `{ error, details? }`: 400 validation, 401 not logged in or bad credentials,
403 disallowed origin, 404 not found or not yours, 409 email already registered, 429 rate limited
(includes a `Retry-After` header and `details: { reason, retryAfterSeconds }`).

```bash
curl -c jar.txt -X POST localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"demo@lifeadmin.local","password":"lifeadmin-demo"}'
curl -b jar.txt localhost:4000/api/tasks
```

## Testing

```bash
npm test             # everything, once (about 25 seconds)
npm run test:watch   # re-runs affected tests as you edit
```

[Vitest](https://vitest.dev) runs three projects from the root `vitest.config.ts`:

- **server**: the real Express app with real routes and SQLite, each test on a fresh
  in-memory database and a random port (`server/test/`). Covers data isolation between
  users, sign-up/login/sessions and their limits, account settings, tasks, notifications and
  the daily summary (with a fake push sender), and the `reset-password` command. Unit tests
  sit next to the code (`*.test.ts`).
- **shared**: the validation rules used by both sides.
- **client**: React in jsdom with Testing Library, against a fake API (`client/src/test/`).
  Covers where logging in and out sends you, the login and task forms, sorting and date
  helpers, and which devices get the iPhone guide or the Install app button.

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs the typecheck, the tests and the build on
every push and pull request. Actions are pinned to exact commits.

**Deploying from GitHub (optional, off by default).** Once the checks pass on `main`, the
workflow can run `fly deploy` for you:

1. Create a deploy token: `fly tokens create deploy -x 999999h`.
2. On GitHub → Settings → Secrets and variables → Actions:
   - **Secrets:** add `FLY_API_TOKEN` with the token.
   - **Variables:** add `AUTO_DEPLOY` = `true`.

From then on every push to `main` that passes is deployed; a failing one never is. To stop,
delete the variable (or set it to anything else). Until then, deploy by hand with `fly deploy`.

## Deploying to Fly.io

Production is **one Fly machine** running one Node server. It serves the built web app and
`/api` from the same origin, with the SQLite database on a Fly volume mounted at `/data`.
Fly provides HTTPS (and redirects http → https). The config is in `fly.toml` and `Dockerfile`.

**One machine only.** Each machine gets its own volume, so a second machine would have a
separate database. Rate-limit counters are also in memory per machine.

**Production environment variables.** Everything else has a safe default.

| Variable | Where | Value |
|---|---|---|
| `NODE_ENV` | `fly.toml` (set) | `production` |
| `PORT` | `fly.toml` (set) | `8080` (matches `internal_port`) |
| `DATABASE_PATH` | `fly.toml` (set) | `/data/life-admin.db` (on the volume) |
| `TRUST_PROXY` | `fly.toml` (set) | `1` (Fly's edge proxy) |
| `SIGNUP_ALLOWED_EMAILS` | **`fly secrets set`** (you) | Emails allowed to sign up, comma-separated |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | **`fly secrets set`** (you) | Push notification keys, from `npm run push:keys`. Without them notifications are off. |
| `CLIENT_ORIGIN` | only with a custom domain | Defaults to `https://<app>.fly.dev` via Fly's `FLY_APP_NAME` |

The only secret keys are the push (VAPID) keys, kept in Fly secrets. Sessions are random
tokens stored in the database. Never commit `.env` files, keys or databases (`.gitignore`
covers them).

**The machine stays on** (`min_machines_running = 1`, `auto_stop_machines = "off"`), because
the reminder scheduler runs inside the app. A stopped machine would send nothing.

First deploy:

```bash
brew install flyctl
fly auth signup                         # or: fly auth login
# Edit fly.toml: set `app` to a unique name, and optionally primary_region (fly platform regions)
fly apps create <app-name>
fly volumes create life_admin_data --region <region> --size 1
fly secrets set SIGNUP_ALLOWED_EMAILS="you@example.com"
npm run push:keys                       # prints a public and a private key
fly secrets set VAPID_PUBLIC_KEY="<public key>" VAPID_PRIVATE_KEY="<private key>"
fly deploy --ha=false
```

Then open `https://<app-name>.fly.dev` and sign up with an invited email. To invite someone
else, update `SIGNUP_ALLOWED_EMAILS` (`fly secrets set` restarts the app). Later deploys are
just `fly deploy`.

**After deploying, run the smoke test** against the live site. It checks auth, cookies,
user isolation, task create/edit/complete/delete, account settings (profile, password,
devices), notification settings (including that push keys are set), the service worker and
manifest, page refresh on app routes, and security headers. It deletes both test accounts at
the end. Invite two test emails first:

```bash
fly secrets set SIGNUP_ALLOWED_EMAILS="you@example.com,smoke-a@example.com,smoke-b@example.com"
SMOKE_A_EMAIL=smoke-a@example.com SMOKE_A_PASSWORD='<choose one>' \
SMOKE_B_EMAIL=smoke-b@example.com SMOKE_B_PASSWORD='<choose one>' \
npm run smoke -- https://<app-name>.fly.dev
```

**Backups:** two layers, both on by default.

- The app writes a consistent snapshot to `/data/backups` nightly and on startup if the last
  one is over a day old. It keeps 14.
- Fly takes daily snapshots of the whole volume, kept 14 days (`snapshot_retention`).

To restore:
- **Download a snapshot:** `fly ssh sftp get /data/backups/<file>.db`.
- **Roll back the live database to a snapshot:**

  ```bash
  fly ssh console -C "cp /data/backups/<file>.db /data/restore.db"
  fly apps restart <app-name>
  ```

  On startup the server swaps `restore.db` in before opening the database. It keeps the
  replaced database as `/data/pre-restore-<time>.db`, so the restore can be undone the
  same way.
- **Restore a whole volume:** `fly volumes snapshots list <volume-id>`, then create a new
  volume from a snapshot.

**Forgotten password:** there's no emailed reset link yet, so set a new one from a shell on
the server. It asks for the password at a hidden prompt and logs the account out of every
device:

```bash
fly ssh console
node server/dist/scripts/reset-password.js you@example.com
```

Locally: `npm run reset-password -w server -- you@example.com`.

**Logs:** `fly logs`. **Shell:** `fly ssh console`.

## Project structure

```
Dockerfile, fly.toml          Production image and Fly.io config (see "Deploying to Fly.io")
vitest.config.ts              Test projects: server, shared, client (see "Testing")
.github/workflows/ci.yml      Typecheck, test, build on every push; optional deploy
shared/src/
  task.ts                     Task types, enums, zod schemas
  auth.ts                     PublicUser type, signup/login schemas
  notifications.ts            Notification settings + push subscription schemas
server/src/
  index.ts                    Entry point: open DB, seed (dev), prune sessions, listen
  app.ts                      Express app: origin check, session middleware, routers
  config.ts                   Env-driven config (future API keys go here)
  db/                         connection (+ restore.db swap-in), forward-only migrations, backups, dev seed, reset
  lib/                        errors, password hashing, cookie parsing, device names from User-Agent
  middleware/                 error handler, rate limiter, origin (CSRF) check, security headers, serve built app
  modules/auth/               users + sessions repos → AuthService → routes, middleware
  modules/tasks/              repository (user-scoped SQL) → service → routes (requireAuth)
  modules/notifications/      settings/subscriptions/sent-log repo → service → routes; daily summary text,
                              Web Push sender (endpoint allowlist), scheduler
  types/express.d.ts          req.user / req.sessionId typings
client/public/                sw.js (service worker: shows push notifications), manifest + Home Screen icons
client/src/
  api/                        fetch wrapper (401 + network errors) + typed auth/tasks clients
  lib/                        auth (session state), clock, toast, forms, dates, task helpers, push (browser side)
  components/ui/              generic: Modal, ConfirmDialog, Alert, FormField, EmptyState, Skeleton, …
  components/layout/          Layout (mobile drawer), Sidebar, AuthLayout, RouteGuards
  components/tasks/           TasksProvider (shared data + dialogs), TaskList/Item/Form, badges
  components/account/         Account page parts: edit profile, change password, devices, delete account
  components/settings/        Notifications on this device, daily summary, iPhone install guide, Install app button, dashboard prompt
  pages/                      Dashboard, Tasks, Account, Settings, Login, Signup, Inbox (coming soon), 404
  styles/global.css           Design tokens, components, light/dark themes, responsive rules
```

### Extending it

1. Add a migration in `server/src/db/migrations.ts` (append only).
2. Create `server/src/modules/<feature>/` with the same repository → service → routes layering.
   Give user-owned tables a `user_id` column and scope every query by it.
3. Mount its router in `server/src/app.ts` and apply `requireAuth`.
4. Put shared types and schemas in `shared/src/` and export them from `shared/src/index.ts`.
