# Life Admin Backlog & Decision Log

A running record of **what we've decided (and why)** and **what we've deferred or want
to consider later**. Update it whenever a decision is made or something is postponed.

- **Backlog:** check items off when done, adding the date. Don't delete them, so the history stays.
- **Decision log:** newest entries at the top of each milestone. Record the choice, the
  reason, and any trade-off we accepted.

---

## Backlog

### 🚀 Before deploying (must do)

*All done 2026-11-05. Live at https://life-admin-josh.fly.dev. See README → "Deploying to Fly.io"
and the decision log ("Deployment prep").*

- [x] **Do the first deploy.** *(Done 2026-11-05: https://life-admin-josh.fly.dev. If not done
      yet, run `npm run smoke` against it; see README.)*
- [x] Put the project in git and on GitHub. *(Done 2026-11-05: public repo
      https://github.com/jofosuamoani/life-admin, branch `main`. Each finished change is committed
      and pushed. Deploying stays a manual `fly deploy`.)*
- [x] Auto-deploy from GitHub. *(Built 2026-12-08, **off until the owner turns it on**: set the
      `FLY_API_TOKEN` secret and the `AUTO_DEPLOY=true` variable; see README → "Continuous
      integration". Only pushes that pass the checks are deployed.)*
- [x] Run with `NODE_ENV=production`: Secure cookies, and the **demo account is disabled**.
      *(Done 2026-11-05: set in `fly.toml`. Checked that the demo login fails in production.)*
- [x] Serve over **HTTPS**. *(Done 2026-11-05: Fly terminates TLS. `force_https` redirects http,
      and HSTS is sent in production.)*
- [x] Set `TRUST_PROXY` for the host. *(Done 2026-11-05: `1` in `fly.toml` for Fly's edge proxy.
      The server warns at startup if it's unset in production.)*
- [x] Set `CLIENT_ORIGIN` to the real origin. *(Done 2026-11-05: in `fly.toml`. The server now
      refuses to start in production without it, or with a non-https one.)*
- [x] Decide how the frontend is served. *(Done 2026-11-05: Express serves `client/dist`, one
      origin.)*
- [x] Server build step. *(Done 2026-11-05: esbuild bundles `server/` + `shared/` into
      `server/dist/index.js`. `npm run build` builds both, and `npm start` runs it.)*
- [x] Database on persistent storage, plus **backups**. *(Done 2026-11-05: Fly volume at `/data`.
      Nightly snapshot (keep 14) plus Fly daily volume snapshots (14 days), and restore via
      `/data/restore.db`.)*
- [x] Security headers. *(Done 2026-11-05: by hand. Strict CSP with no 'unsafe-inline': React's
      `style={}` is applied via the DOM, which CSP allows. Also HSTS, frame-ancestors/X-Frame-Options,
      nosniff, Referrer-Policy, COOP/CORP, Permissions-Policy.)*
- [x] Rate-limit counters for multiple instances. *(N/A 2026-11-05: we run exactly one Fly machine.
      Still in memory, so they reset on deploy or restart. Revisit if we scale out.)*
- [x] Email verification and a CAPTCHA on signup. *(Deferred 2026-11-05: the first deploy is
      invite-only via `SIGNUP_ALLOWED_EMAILS`, and production sign-ups are closed by default. Both
      are now under "Before a public launch".)*

### 🌍 Before a public launch (open sign-ups)

- [ ] Email verification (needs an email provider, e.g. Resend or Postmark). Then always say
      "check your email" on signup, so it no longer reveals which emails are registered.
- [ ] CAPTCHA on signup (e.g. Cloudflare Turnstile). The CSP will need its domain added.
- [ ] Password reset (see Accounts). Without it, a forgotten password means asking the owner,
      who runs the reset command on the server.
- [ ] Off-site backups (e.g. Litestream to S3/R2). Today's snapshots and Fly's volume snapshots
      both live with Fly.
- [ ] Uptime monitoring/alerts (e.g. a free health-check pinger on `/api/health`).
- [ ] Error alerting and log retention (e.g. Sentry, or shipping `fly logs` somewhere). Today a
      500 is only visible if someone is watching `fly logs`, and Fly keeps logs only briefly.
- [ ] Custom domain (`fly certs add`). Update `CLIENT_ORIGIN` when it changes.
- [ ] Privacy policy / terms if strangers' data is stored.

### 🔐 Security

- [x] **Automated tests for data isolation** (User A can't read, change or delete User B's
      tasks) and for auth. *(Done 2026-12-08: `server/test/isolation.test.ts` and `auth.test.ts`,
      run on every push by CI.)*
- [ ] Per-email login cap across all IPs (e.g. 20/hour) and/or a CAPTCHA after repeated
      failures, against attacks spread across many IPs (botnets). The current limits are per IP + email and per IP.
- [ ] Re-enter password before sensitive actions (connecting Gmail, viewing documents), once
      integrations exist. *(Already done 2026-11-16 for changing email or password and for deleting
      the account.)*
- [ ] Two-factor authentication.
- [ ] Check new passwords against breached-password lists (HIBP k-anonymity API).
- [ ] Signup reveals whether an email is registered (409 response). Fine for now;
      revisit with email verification (e.g. always say "check your email"). Changing your email
      to one that's taken says so too, but only after the correct password, and it's rate-limited.
- [ ] Rotate the session token when a session is extended (it currently keeps the same token).
- [ ] scrypt uses ~128 MB per hash; many concurrent logins could spike memory. Consider
      a concurrency cap on hashing.
- [ ] Audit log of logins, logouts and failed attempts.
- [ ] CSRF: currently SameSite=Lax plus an Origin check. Revisit (e.g. CSRF tokens) if
      the app ever spans multiple subdomains or needs cross-site requests.

### 👤 Accounts

- [ ] Password reset ("forgot password"). *(Skipped 2026-11-16: needs an email service, and
      Resend can only email other people from a domain we own. Until then, a forgotten password
      means the owner runs `reset-password` on the server (added 2026-12-04). Options when it's needed: email reset via Resend
      plus a custom domain, or an owner-issued one-time reset link from a server command.)*
- [x] Change password, and **revoke other sessions** when it changes. *(Done 2026-11-16: all
      other devices are logged out, and this one gets a new session token.)*
- [x] "Log out of all devices" / list of active sessions. *(Done 2026-11-16: Devices card with
      browser/OS, last active, per-device and "all other devices" logout.)*
- [x] Edit name and email on the Account page. *(Done 2026-11-16: email change needs the password.)*
- [x] Delete account. *(Done 2026-11-16: password-confirmed. `npm run smoke` now deletes its two
      test accounts at the end.)*
- [ ] Verify a new email address before switching to it (send a confirmation link to the new
      address). Needs email sending, like password reset. Today the change is immediate once the
      password is confirmed.
- [ ] Invite-only mode doesn't apply to email changes: an invited user can change their email to
      one that isn't on the invite list. Harmless (they already have an account), but noted.
- [ ] Undo window for account deletion (e.g. 7 days before data is really removed). Today it's
      immediate; the nightly backups are the only way back.

### ✅ Tasks & dashboard

- [x] **Edit an existing task** (title, category, due date, priority). *(Done 2026-11-04: edit
      dialog opened from the task title or pencil icon.)*
- [ ] Late-night greeting: 2 AM currently says "Good morning".
- [x] Onboarding for new accounts. *(Done 2026-11-04: "Welcome to Life Admin" empty state with a
      New task button. Optional example tasks still not offered.)*
- [x] Notes/description field on tasks; recurring tasks (e.g. yearly renewals). *(Done 2026-12-11:
      notes (searchable, first line shown on the task) and "Repeats" from every week to every
      year. See decision log.)*
- [ ] Repeating tasks: "every N days/weeks" and custom intervals (e.g. every 2 years for a
      passport photo, every 10 years for the passport itself) aren't offered yet.
- [ ] Repeating tasks: a month-end date drifts (Jan 31 → Feb 28 → Mar 28), because the next date
      is counted from the last one. Would need the original day stored to fix.
- [ ] Repeating tasks: an overdue weekly task that is finally done adds a next one that may
      already be overdue (it counts from the due date, by design for renewals). Could offer
      "count from when it's done" as an option.
- [ ] Reopening a completed repeating task removes the next occurrence even if you'd edited it
      (e.g. added notes). Rare; could ask first instead.
- [ ] Notes are plain text: no links you can click, no formatting.
- [ ] Inbox page is a placeholder ("Coming soon", marked "Soon" in the sidebar). *(Settings became
      real on 2026-12-03 with notifications; appearance options are still to come.)*
- [ ] Undo for delete (currently a confirmation dialog; completing a task already has Undo).
- [ ] Warn before closing the task dialog with unsaved changes.
- [x] **Sort the task list.** *(Done 2026-11-19: Due date, Priority, Date added, Title, each
      with a button to reverse the order. See decision log.)*
- [ ] Remember the chosen sort between visits (today it lives only in the URL, so the sidebar
      link resets it to Due date). Could be a per-user setting once Settings exists.
- [ ] "Recently completed" sort for the Completed tab needs a `completed_at` column
      (`updatedAt` changes on any edit, so it isn't a reliable stand-in).
- [ ] Search, filtering and sorting run in the browser over all tasks; move them to the API (with
      pagination) if task lists get large.

### 🎨 UX polish

- [x] The task-page error banner always adds "Is the API server running on port 4000?",
      even for unrelated errors. *(Fixed 2026-11-04: network failures get their own message.)*
- [x] Explain on the login page why you were sent there. *(Done 2026-11-04: "You've been logged
      out" / "Your session has ended…")*
- [x] Show the actual wait time when login or signup is rate-limited. *(Done 2026-11-05: live
      countdown that clears itself when the wait is over.)*
- [ ] The app uses the system font. Consider bundling a font (e.g. Inter) locally for a
      consistent look across devices (avoid a third-party font CDN for privacy).
- [x] An ended session (90-day cap, revoked) wasn't noticed until the next save, and task changes
      from another tab or device didn't show until a refresh. *(Done 2026-11-05: re-check and
      refresh on returning to the tab. See decision log.)*
- [ ] **Keep what the user typed when the session ends mid-edit.** If a create/edit form is open
      (or saved) when the session turns out to have ended, the user is sent to login and the
      draft is lost. Option: stash the draft in `sessionStorage` and offer to restore it after
      logging back in.
- [ ] Live updates while the tab stays open and visible (e.g. polling or server push). Today,
      another device's changes only arrive on return to the tab, on a save, or on a refresh.
      Probably only worth it once multi-device use or integrations (email, calendar) need it.
- [x] An empty account's dashboard flashed the full layout (stat cards, task rows, New task button)
      while loading, before the welcome screen. *(Fixed 2026-11-05: see decision log.)*
- [ ] "Remember where I was" survives only while the tab is open (router history state). Could
      use `sessionStorage` if that matters.

### 🛠 Engineering / tech debt

- [ ] Audit `global.css` for rules overridden by a later generic rule with the same selector
      weight (`.input`, `.icon-button`, `.button`). Two bugs so far: the sidebar X and the
      category filter width.
- [x] Automated test suite and CI (typecheck, build, tests on every change). *(Done 2026-12-08:
      Vitest, 167 tests across server, shared and client; GitHub Actions. See decision log.)*
- [ ] Not covered by automated tests yet: the Account page dialogs, the Dashboard and Tasks pages'
      UI (filters, sort control), Settings cards other than Install app, the service worker, real
      push delivery and real browsers (Safari, Android). Those were checked by hand or with
      one-off browser scripts. Browser end-to-end tests (e.g. Playwright) could cover them.
- [ ] Test coverage report (`@vitest/coverage-v8`) to spot untested code.
- [ ] No linter (ESLint, including the React hooks rules) is configured.
- [x] Each page fetched its own copy of tasks. *(Fixed 2026-11-04: one shared `TasksProvider`
      for the signed-in area.)*
- [ ] `node:sqlite` is marked experimental in Node 24 (prints a warning). Watch for it
      going stable, or swap drivers. The repository layer keeps that change contained.
- [ ] Task data is shared via a hand-written context (`TasksProvider`). If more data types are
      added (emails, events, documents), consider a data-fetching library (e.g. TanStack Query)
      instead of one provider per type.
- [ ] Migrations are forward-only with no rollback. Take an automatic snapshot right before
      running pending migrations (today the startup backup only runs if the newest is over 24 h
      old). Until then: before a deploy that adds a migration, run
      `fly ssh console -C "ls -t /data/backups"` to check there's a recent snapshot.
- [ ] Scaling past one machine. Production must stay a single Fly machine (SQLite on its volume,
      in-memory rate limits). If that's ever outgrown: Postgres (e.g. Fly Postgres/Neon) behind the
      existing repository layer, plus shared rate-limit storage. Not needed for personal use.
- [x] Dates are calendar dates in the browser's local time zone; the server had no notion of
      the user's time zone. *(Done 2026-12-03 for notifications: each user's IANA time zone is
      stored with their notification settings, set from the browser and editable in Settings.
      Task due dates are still plain calendar dates.)*

### 🔔 Notifications

*Phase 1 done 2026-12-03: browser push daily summary. See decision log ("Milestone 4").*

- [x] **Browser push notifications**: daily summary at a chosen time, per-device on/off, test
      button, Settings page, iPhone "Add to Home Screen" guide, dashboard prompt. One Fly machine
      kept always on for the scheduler.
- [ ] **Phase 2: email.** Daily summary by email (and later per-task reminders). Needs a domain
      we own (~$10–15/yr) plus an email service (Resend or Postmark free tier), with SPF/DKIM set
      up. Every email needs a one-click unsubscribe link. The same setup unlocks password reset
      and email verification (see Accounts and Security).
- [ ] Reminders a few days before a due date, chosen per task (e.g. passport renewal: 30 days
      before). Needs a reminder field on tasks and its own sent-log keys.
- [ ] In-app notifications (bell or the Inbox page), for people who don't turn on push.
- [ ] Android was checked with Chrome on desktop plus an emulated Android phone (Chrome's real
      install offer and a simulated one). Do a manual check of Install app and push on a real
      Android phone after deploying.
- [ ] Calendar feed: a private `.ics` URL that Google/Apple Calendar subscribe to, so due dates
      show up with the calendar's own alerts. Needs a revocable per-user secret token.
- [ ] "Mark done" and "Snooze" buttons on the notification itself (the service worker would call
      the API; it's same-origin, so the session cookie is sent).
- [ ] Option to hide task names on the lock screen ("You have 2 tasks due today" only).
- [ ] Notifications stop when that device's login ends (30 days unused, or the 90-day cap), until
      the user opens the app and logs in again (it then reconnects automatically). If that bites,
      keep subscriptions alive independently of sessions, but still delete them on explicit
      logout.
- [ ] Overdue tasks are counted in every daily summary until they're done. If that feels naggy,
      add snooze or stop counting tasks overdue for more than N days.
- [ ] Moving the summary time to earlier than "now" (within 2 hours) sends today's summary right
      away, if it hasn't gone yet. Harmless, but could wait until tomorrow instead.
- [x] The Settings time picker offers half-hour steps (the API accepts any minute). *(Done
      2026-12-29: 5-minute steps.)*
- [ ] A summary counts as "sent" (in the log and the sent-log) if any one device accepted it, so a
      device that fails every day goes unnoticed (this hid the iPhone topic bug, 2026-12-27).
      Could show "last delivered" per device in the Devices list, or alert on repeated failures.
- [x] The day is checked once, at the summary time: if nothing was due then, adding a task due
      today later that day doesn't send a summary. *(Moot 2026-12-29: a summary now goes out every
      day, "Nothing due today" included. A task added after the summary still isn't announced.)*
- [ ] The Settings test button sends without a topic, so it doesn't exercise exactly what the
      daily summary sends. Could send it with the same options.
- [ ] Changing the VAPID keys invalidates every browser's subscription (each device would need to
      turn notifications on again). Don't rotate them without a reason; if they're ever leaked,
      rotate and accept that.
- [ ] The scheduler checks every user with push each minute. Fine for a handful of users; with
      many, query only users whose local summary time is near.
- [ ] Notification permission prompts can't be tested automatically on a real iPhone; iOS was
      checked by emulation (Safari tab → guide, Home Screen mode → Turn on). Do a manual check on
      a real iPhone after deploying.

### 🔮 Future milestones (AI, email, calendar, documents)

Notes to carry forward when building these:

- [ ] Every new user-owned table gets a `user_id` column, and **every query is scoped by it**
      (same pattern as tasks). Mount new routers behind `requireAuth`.
- [ ] AI and integrations should call **services** (e.g. `TaskService.create`), not
      repositories, so validation and ownership rules stay in one place.
- [ ] OAuth tokens (Gmail, Calendar) must be stored **encrypted**, with secrets in env/config.
- [ ] Links from emails to tasks rely on the "return to the page you came from after login"
      behaviour, so keep it working.
- [ ] Re-authentication before connecting accounts (see Security).

---

## Decision log

### Daily summary every day, 5-minute times (2026-12-29)

| Decision | Why |
|---|---|
| **A summary is sent every day**, owner's choice (replaces "nothing on days with nothing due" from Milestone 4). On a quiet day it says "Nothing due today / No overdue tasks, and nothing due tomorrow." This includes accounts with no tasks. | Silence was ambiguous: it couldn't be told apart from notifications being broken (which they were on iPhone). A daily "all clear" confirms they're working. |
| **The summary time is picked in 5-minute steps** (288 choices), still a dropdown. A saved time off the grid is kept in the list. | Owner asked for finer times than half-hourly. A dropdown behaves the same on every browser, where iOS ignores `step` on a native time input. The API already accepted any minute. |

### Fix: daily summaries never reached iPhones (2026-12-27)

| Decision | Why |
|---|---|
| **The summary's push topic is now `dailysummary`** (was `daily-summary`). Topics are letters and digits only, and a test checks it. | Apple's push service rejected every summary with `400 BadWebPushTopic`: it doesn't accept the `-` and `_` that the Web Push standard allows. Chrome accepted it, and the Settings test button sends no topic, so the test worked on iPhone while daily summaries silently failed. Since phase 1 went live, no iPhone has received a summary. |
| **Failed sends now log the push service's reason** (the response body), not just the status code. | The log said only "Received unexpected response code"; the reason had to be found by a manual send from the server. |

### Notes and repeating tasks (2026-12-11)

| Decision | Why |
|---|---|
| **Notes are one plain-text field** (up to 2000 characters), its first line shown under the title, and searched along with titles. | Enough for reference numbers and "what to bring"; plain text has nothing to sanitise. |
| **Repeat choices: every week, month, 3 months, 6 months or year.** No "daily", no custom intervals yet. | These cover life admin (bills, renewals, services); a short list keeps the form simple. |
| **A repeating task needs a due date**, checked by the shared rules (form and server), including when a later edit would remove the date. | The next date is counted from it. |
| **Completing creates a new task for the next occurrence** (same title, category, priority, notes) rather than moving the date of the same task. The completed one keeps its date and becomes a one-off, so it stays in the Completed list as a record. | History of when things were done, and the Completed count stays honest. Handing the repeat to the new task means only one task in the chain ever repeats. |
| **The next date counts from the due date, not the day it was done.** Month steps keep the day or use the month's last day (Jan 31 → Feb 28). | A renewal done late still falls due on its usual date next year. |
| **Undo/reopen reverses it:** the new task stores which task created it (`repeated_from`); reopening the old one deletes the new one if it's still open, and gives the repeat back. Done in one database transaction with the completion check, so double-clicks can't create two. | Undo after ticking by mistake should leave no trace. If the next one was already completed, it's left alone. |
| **The app reloads the task list after completing or reopening a repeating task**, instead of the API returning the extra task. | Keeps `PATCH /api/tasks/:id` returning one task as before; it's one extra request, only for repeating tasks. |
| **Demo data:** the credit card bill repeats monthly, the car registration yearly, and the passport task has notes. | So the features show up in the demo account. |

### Automated tests and CI (2026-12-08)

| Decision | Why |
|---|---|
| **Vitest for everything** (server, shared, client), one `npm test` from the root. | Works with TypeScript and the Vite/React setup without extra build steps; one tool, one command. Versions chosen were at least two weeks old (Vitest 5.1.1, jsdom 29.1.1: newer jsdom needs Node 24.15+). |
| **Server tests use the real app** (all middleware, routes and SQL) on an in-memory database and a random port, instead of mocking repositories. | Data isolation, cookies, CSRF and rate limits live in the wiring between layers; mocks would hide exactly the bugs that matter. Each test gets a fresh app, so tests don't share state. |
| **No supertest:** a ~40-line client over `fetch` keeps a cookie like a browser. | One less dependency; Node's fetch is enough. |
| **Push is faked in tests** (`createApp(db, { push })`). | No network calls or real keys in tests; the fake records what would have been sent and can simulate "gone" subscriptions. |
| **Client tests run the whole `<App>` against a fake API** for login/logout routing, plus focused tests of forms and helpers. | Redirect rules span the router, auth state and pages; testing them together catches more. |
| **Checked that the tests catch real bugs:** a delete that ignored the owner, an open redirect after login, and a summary sent all day were each introduced on purpose and each made tests fail. | A test suite that passes no matter what is worse than none. |
| **CI pins GitHub Actions to commit SHAs** and gives the workflow read-only repo access. | Public repo: a moved tag on a third-party action can't change what runs. |
| **Auto-deploy is built but off** until the owner sets `AUTO_DEPLOY=true` and a `FLY_API_TOKEN` secret. | Deploying stays the owner's decision; the workflow only deploys pushes that passed the checks, one at a time. |
| **No linter yet.** | Separate change; would add noise to this one. Still in the backlog. |

### Install app button (2026-12-07)

| Decision | Why |
|---|---|
| **Settings shows an "Install app" card when the browser offers to install** (Chrome/Edge on Android and desktop), using the browser's own dialog. Wording says "home screen" on Android, "this computer" elsewhere. | On Android, installing is optional (push works in a normal tab) and hidden in Chrome's ⋮ menu; one tap is easier. Safari and Firefox never offer it, so the card stays hidden there; iPhone keeps its Add to Home Screen guide. |
| **The browser's own install banner is suppressed** in favour of our button. | The offer is kept for the button; Chrome's mini-banner is being phased out anyway. |
| **Not shown on the dashboard.** | The dashboard already has the reminders prompt; installing is a nice-to-have, not a need. |

### Owner password reset command (2026-12-04)

| Decision | Why |
|---|---|
| **A server command, `reset-password`, sets a new password** (the owner forgot theirs). Run over `fly ssh console`. | No email service yet, so there's no self-service reset. A command keeps it owner-only with no new web endpoint to attack. |
| **The password is typed at a hidden prompt**, never passed as an argument. | Keeps it out of shell history, process lists, logs and chat. |
| **It logs the account out everywhere** (which also turns off its notifications until the next login). | Same rule as changing the password: if the account was at risk, no old session keeps working. |
| **When run as root it switches to the `node` user.** It doesn't run migrations or the restore step. | Files SQLite creates stay writable by the server, and a one-off command can't replace the live database while the server is running. |

### Deployment prep (2026-11-05)

| Decision | Why / trade-off |
|---|---|
| **Source control** (2026-11-05): public GitHub repo `jofosuamoani/life-admin`, one branch (`main`). Every finished, tested change is committed and pushed. Deploys stay manual (`fly deploy`). | Public for the portfolio. Checked before the first push: only source and config are tracked, with no databases, `.env` files, keys or real emails. The invite list lives in a Fly secret, not the repo. Auto-deploy waits for CI (see Before deploying). |
| Production-readiness review (2026-11-05): 4xx errors from Express/body-parser (body too large, bad charset) now return 413/415 with fixed messages instead of 500 plus a logged stack trace. `CLIENT_ORIGIN` defaults to `https://$FLY_APP_NAME.fly.dev`. `.gitignore` covers databases, backups and keys anywhere in the repo. Added `npm run smoke` (live-site test: auth, isolation, CRUD, routing, headers). | Client mistakes shouldn't look like server bugs or fill the logs. No production URL is hard-coded. The post-deploy isolation check can be repeated. SQLite on a Fly volume kept: persistent, single machine, so no database migration is needed. |
| **Host: Fly.io**, one machine, SQLite on a 1 GB volume at `/data`. | Chosen over Railway/Render: real persistent volumes with built-in daily snapshots, automatic HTTPS, about $2–5/month. **Must stay one machine** (`fly deploy --ha=false`): a second machine gets a separate volume, so a split database. |
| Machine stops when idle (`min_machines_running = 0`). | Cheapest. The first request after idle takes ~1–2 s to wake it. In-memory rate-limit counters reset when it stops. Acceptable for a personal app. |
| **Express serves the built app** (`client/dist`) on the same origin as `/api`. | The cookie (SameSite=Lax, `__Host-`) and the CSRF origin check stay exactly as designed. Hashed `/assets/*` are cached for a year; `index.html` is `no-cache`, so deploys show up on the next load. |
| **Server bundled with esbuild** (`server/dist/index.js`, with sourcemaps). npm packages stay external, and `shared/` is bundled in. | esbuild was already installed (via tsx/Vite) and is now an explicit devDependency. The alternative, tsc plus building `shared/` as its own package, means more config for no gain. |
| Docker image runs as the unprivileged `node` user. The entrypoint chowns the root-owned Fly volume, then drops privileges with `setpriv`. | Avoids running the app as root. |
| **Invite-only sign-ups**: `SIGNUP_ALLOWED_EMAILS`. Production defaults to closed. `SIGNUP_OPEN=true` opens it to everyone. | The first deploy is for the owner and invited people, so email verification and a CAPTCHA (which need third-party services) wait for a public launch. The invite check runs before the "already registered" check, so uninvited people can't probe which emails exist. |
| Production config is validated at startup: `CLIENT_ORIGIN` required and https (localhost excepted). A warning if `TRUST_PROXY` is unset. | Better to fail loudly at deploy than ship broken writes or shared rate limits. |
| **Security headers by hand** (no helmet). Strict CSP: `default-src 'self'`, no inline scripts or styles. | Vite's build has no inline code, and React's `style={}` goes through the DOM, which CSP allows. Verified in Chrome: no CSP violations across signup, tasks and dashboard. |
| Session cookie is `__Host-la_session` when Secure (production). | Browsers then guarantee Secure, Path=/ and no Domain, so other subdomains can't plant or overwrite it. Dev keeps `la_session` (plain http). |
| **Backups:** nightly SQLite online-backup snapshot to `/data/backups` (keep 14; also taken at startup if the newest is over 24 h old, since an idle-stopped machine may miss the timer). Plus Fly volume snapshots (14 days). | No extra services. The online backup is consistent while the app runs, unlike copying the file. Both copies are with Fly, so off-site backups are in "Before a public launch". |
| **Restore:** put a snapshot at `/data/restore.db` and restart. The server swaps it in before opening the database, and keeps the old one as `pre-restore-<time>.db`. | Fly machines can't be shelled into while stopped, so restoring through the app's own startup is the safe path. Tested end to end. |
| VM memory 512 MB. | scrypt uses ~128 MB per hash, so 256 MB could run out of memory with two simultaneous logins. |

### Milestone 4: Notifications, phase 1 (2026-12-03)

| Decision | Why / trade-off |
|---|---|
| **Browser push first, email later** (owner's choice). Phase 1 is Web Push only. | Free, no outside service or domain needed, and timely. Email needs a domain plus an email provider, so it's Phase 2, together with password reset. SMS, native apps and Slack/Discord were ruled out (cost, compliance, wrong place for personal admin). |
| **One machine always on** (`min_machines_running = 1`, `auto_stop_machines = "off"`), owner approved ~$3–5/month. | The scheduler runs inside the app; Fly stopping an idle machine would mean no reminders. Cheaper than a separate scheduled job, and more reliable than waking the app from GitHub Actions cron. |
| **One daily summary**, at a chosen time (default 8:00 AM) in the user's time zone: tasks due today (up to 3 listed), plus counts of overdue and due tomorrow. Nothing on days with nothing due. One notification per day, replacing the previous one (same tag/topic). | A reminder app that nags gets muted. Separate "due today" and "overdue" pushes would repeat what the summary says. |
| **Sent log** (`notification_log`, key `daily:<local date>`), claimed *before* sending. Catch-up window: up to 2 hours late, otherwise skip that day. | At most one summary per local day, even across restarts and deploys (at-most-once: a crash mid-send loses that day's summary rather than duplicating it). Catch-up covers a deploy at 8:00; a summary at 4 PM would be odd. DST gaps are covered by the window too. |
| **Time zone** stored per user (IANA name), set automatically from the browser on the first visit to Settings or when turning notifications on, and editable. With no time zone, no summary is sent. | "8 AM" and "due today" need the user's zone; the server ran in UTC. Guessing could send at 3 AM. Settings offers "Use that" when the device's zone differs from the saved one (travel). |
| **Subscriptions tied to the session** (`ON DELETE CASCADE`). | Logging a device out, logging out remotely from Devices, a password change (which ends other sessions) or account deletion all stop notifications to that device with no extra code. Trade-off: they also stop when a session expires (see backlog). |
| **Reconnecting automatically** only for the same person: the browser remembers per user (`localStorage` `la:push:<id>`) that they turned notifications on. On app load, or after a password change, it re-registers the browser's existing subscription with the current session. | After a password change or logging back in, notifications keep working without a second permission prompt. A different account logging in on the same browser doesn't silently inherit notifications. If browser permission was revoked meanwhile, the device is turned off on the server too. |
| **SSRF guard:** subscription endpoints must be https on the browsers' push services (`fcm.googleapis.com`, `*.push.apple.com`, Mozilla, Windows), default port, no credentials. | The server makes outgoing requests to whatever endpoint a client registers. Without an allowlist, a signed-in user could point it at internal addresses. A test-only override (`PUSH_ALLOW_ANY_ENDPOINT`) is ignored in production. |
| **VAPID keys** from Fly secrets in production (push is off, with a startup warning, if they're missing). In development they're generated once into `server/data/vapid-dev-keys.json` (gitignored). | Keeps keys out of the repo and the database. Dev "just works" without setup. Setting only one key refuses to start, instead of failing later. |
| **`web-push` 3.6.7**, pinned exactly (not 4.0.0). | Standard library for VAPID signing and payload encryption; not worth hand-rolling crypto. 4.0.0 was released 2026-11-06, under a month earlier, so the long-established 3.6.7 (Jan 2024) was chosen. `npm audit`: 0 vulnerabilities. |
| **Service worker only handles push and notification clicks**: no offline caching. Clicking opens or focuses Life Admin at the notification's page (same-site paths only). `sw.js` and the manifest are served `no-cache`. | Offline caching risks serving stale code after a deploy, and isn't needed. |
| **Installable app**: web app manifest (standalone), Home Screen icons (PNG, rendered from the favicon design), Android badge icon. | Required for push on iPhone/iPad, and nice on Android/desktop too. |
| **iPhone guide**: on iPhone/iPad in a browser tab (not the Home Screen app), Settings shows numbered steps (Share → Add to Home Screen → open it and log in → Turn on) instead of the Turn on button. It warns that the Home Screen app has its own login. | iOS only allows web push from Home Screen apps (16.4+), and its separate login surprises people. |
| **Permission asked only from the "Turn on notifications" click**, never on page load. Blocked permission shows how to unblock it (browser site settings, or iOS Settings → Notifications). A private/Incognito window, where Chrome refuses push, gets a clear message. | Browsers penalise prompts on page load, and people decline them. |
| **Dashboard prompt** to set up reminders: shown when the user has open tasks with due dates, notifications aren't on for this device and could be, until dismissed (`localStorage`, per user). On iPhone it says "Show me how". | Discoverability without nagging: one dismissible card, never shown where it can't work or was blocked. |
| Account page's Devices list shows a bell on devices that get notifications; Settings says how many other devices get them. | One place to see where reminders go. To stop them on another device, log it out. |
| Test notifications: 5 per 10 minutes per account. At most 20 subscribed browsers per account. | Abuse limits; normal use never gets close. |

### Task sorting (2026-11-19)

| Decision | Why / trade-off |
|---|---|
| **Sort dropdown on the Tasks page**: Due date (default), Priority, Date added, Title. Kept in the URL (`?sort=`) like the other filters; the default is left out of the URL, and an unknown value falls back to it. "Clear filters" keeps the sort and direction. | Survives refresh and works in shared links. Sorting is ordering, not filtering, so clearing filters shouldn't reset it. |
| **Direction button** joined to the dropdown reverses the order (`?dir=reverse`). Each sort starts in its natural direction: soonest due, highest priority, newest, A to Z. Picking a different sort resets the direction. The button's icon shows ascending/descending and its label and tooltip say the order in words ("Latest first"). | Owner asked for reversible sorts (2026-11-19). A separate button rather than "pick the same option again to flip it", which a dropdown can't detect reliably (especially on phones). With a direction button, Newest and Oldest became one "Date added" option; old `?sort=newest` / `?sort=oldest` links still work. |
| Open tasks always come before completed ones, whatever the sort or direction. Reversing flips only the main key: tasks with no due date stay last, and tie-breakers keep their natural order (Due date → priority, Priority → soonest due, Title → soonest due), then id. | Keeps the "All" tab readable and the order stable. "Latest first" showing undated tasks at the top would bury the ones with real dates. |
| Title sort ignores case and orders numbers naturally ("Task 9" before "Task 10"). | Matches what people expect; plain string comparison puts lowercase after uppercase and "10" before "9". |
| Sorting happens in the browser; the API and the dashboard are unchanged (still due-date order). | Every task is already loaded client-side, so no server change was needed. See the backlog item on moving search, filtering and sorting to the API if lists get large. |
| On phones, category and sort share a row below the search on wider phones (about 410px and up, e.g. 430px), and each gets its own full-width row on narrower ones (375px, 320px). Each control is always at least as wide as its longest option. | Both together need ~340px of toolbar width. Wrapping beats clipping (the iPhone bug that hit the category filter). Fitting one row at 375px would need custom-styled dropdowns (`appearance: none` + our own arrow) everywhere, which would also make widths predictable on iOS. Not worth it for this change. |

### Milestone 3: Account settings (2026-11-16)

| Decision | Why / trade-off |
|---|---|
| **Password reset skipped for now** (owner's choice). | Self-service reset needs an email service plus a domain we own; an owner-issued reset link was the other option. Invite-only use makes it rare. |
| **Current password required** to change the email or password, or to delete the account. A name change needs none. | Standard protection if someone gets hold of an open, logged-in browser. A wrong password returns `400` on that field, not `401`, because the client treats `401` as "session ended" and would log the user out. |
| **Failed re-entered passwords: 10 per account per 15 minutes** (counted per user, not per IP). | A stolen session can't be used to guess the password quickly. Per user, because the attacker would already be signed in, so their IP doesn't matter. |
| **Changing the password ends every other session and rotates this one** (new token and cookie). | If the password changed because the account was compromised, no old session, including a stolen copy of this one, keeps working. The user stays logged in here. |
| **Devices list** (owner's choice over a single "log out everywhere" button): browser and OS from the User-Agent, login time, last active. Per-device logout, and "all other devices" when there are 2 or more. | Lets people see where they're logged in. Only the User-Agent is stored, no IP addresses. "Last active" is written at most every 5 minutes, not on every request. |
| Sessions are identified to the client by the first 16 hex characters of their stored hash, always scoped to the user. | The client never sees the full database key. A hash prefix can't be turned back into a token. No migration was needed for a separate id column. |
| Sessions from before this update (no browser recorded) get their browser filled in on their next request, and it's never overwritten after that. | Otherwise every existing login, including on the live site, would show as "Unknown device" until it logged in again. Tested on a copy of the pre-update dev database. |
| The current device can't be logged out from the devices list. | The Log out card does that, and it also clears the app state. Avoids two different ways to log out of this device. |
| **Account deletion is immediate** and cascades to tasks and sessions. Afterwards the login page says the account was deleted. | Simple and honest. The nightly backups are the only way back; an undo window is in the backlog. |
| Changing the email is immediate once the password is confirmed (no confirmation link). | Verification needs email sending (see backlog). The new email is normalised the same way as at signup. |
| The 401 handler now covers the new `/api/auth/*` account endpoints. Only login, signup, logout and the session check (`GET /me`) handle 401 themselves. | Before, every `/auth/` path was excluded, so an expired session during a profile edit would have shown an error instead of logging the user out. |

### Milestone 2.5: MVP polish (2026-11-04)

| Decision | Why / trade-off |
|---|---|
| **Rate-limit wait time** (2026-11-05): a 429 says how long is left ("…Please try again in 12 minutes."). It also returns `details: { reason, retryAfterSeconds }` alongside the `Retry-After` header. The login and signup pages count down live (minutes, then seconds) and remove the message when the wait is over. | The old text always said "15 minutes" / "an hour", even with 2 minutes left. The submit button stays enabled: the login lock is per email, so trying a different account is legitimate, and a blocked attempt doesn't extend the wait. |
| **Re-check on return** (2026-11-05): after the user has been away from the tab for ≥ 1 minute, `AuthProvider` quietly re-checks the session (`GET /auth/me`) and `TasksProvider` refreshes the task list. Both use one shared `useOnReturn` hook. | Matches common practice (Gmail, Notion, Linear). The login check is separate from the task data so future features (Inbox, Documents) can each refresh their own data with the same hook. Silent: no spinner, and network errors are ignored. A refresh that started before a local change is discarded, so it can't undo the change. Not done: polling or live updates, a countdown to expiry (overkill with 30-day sliding sessions). |
| Login redirect rejects paths starting with `//` (they'd be read as another website). Mistyped `//tasks` URLs therefore land on the dashboard. | Deliberate open-redirect protection. Collapsing duplicate slashes would be safe if it ever matters. |
| The "Log in" and "Create an account" links pass the remembered page along (2026-11-05 fix). | Switching between login and signup used to drop it, so login landed on the dashboard. The remembered page lives in router history state, so it's still lost if the tab is closed. That's acceptable; sessionStorage could keep it if needed. |
| The login page's "logged out" / "session ended" notice is dismissed on the first login attempt (2026-11-05 fix). | It used to be hidden only while an error showed, so it flashed back during each retry. |
| **Dashboard loading placeholder matches what's coming** (2026-11-05): the browser remembers per user whether they had any tasks last time (`localStorage` `la:hasTasks:<id>`, yes/no only). Had tasks: stat-card and task-row placeholders, as before. No tasks, or unknown (first visit, new device, private mode): a plain card with a spinner, sized like the welcome card, and no header New task button. | An empty account flashed the full layout before the welcome screen, which was most noticeable on a cold start. Only a yes/no is stored, never task data, and every storage access is guarded. If the guess is wrong (tasks added on another device), it just shows the other placeholder briefly. |
| Tasks category filter is a fixed compact width on desktop (170px) (2026-11-05 fix). On phones it sizes to its longest option (`width: auto`), because the fixed 150px clipped "All categories" on iPhone, where Safari adds its own arrow and padding. | It was stretching because the generic `.input { width: 100% }` rule overrode it. Follow-up: audit `global.css` for other rules placed before a generic rule that overrides them (see Engineering). |
| Sidebar close (X) button only appears while the mobile drawer is open (2026-11-05 fix). | It was always visible because the generic `.icon-button` rule overrode its `display: none`. |
| Components split into `components/ui` (generic), `components/layout`, `components/tasks`. | Clear home for reusable pieces as the app grows. |
| One `TasksProvider` inside the signed-in layout holds task data and the **single** create/edit dialog and delete confirmation. | No refetch or flicker between pages, consistent behaviour everywhere, and no hidden dialog per task row. Being inside the signed-in layout means it's discarded on logout, so no user's data lingers for the next. |
| Create and edit happen in a modal dialog (native `<dialog>`); delete keeps a confirmation; completing shows a toast with **Undo**. | Familiar SaaS patterns. Delete is permanent, so it confirms; completing is easily reversible, so it doesn't. |
| Small toast system (`lib/toast.tsx`) instead of a library. | Covers success, error and Undo in ~100 lines; no new dependency. |
| Task filters (status, category, search) live in the **URL**. | Survive refresh, and the dashboard can link straight to a filtered view (e.g. a category). |
| Light sidebar; it becomes a slide-in drawer below 900px. Account section stays at the bottom (avatar + name + "Account" → Account page; separate logout button). | Matches modern productivity apps; on mobile the full account section is still reachable. |
| Row actions appear on hover for mouse users and are always visible on touch devices (`@media (hover: hover)`). | The old version hid them on tablets and touch laptops. |
| Login errors stay generic ("Incorrect email or password"). Signup still says when an email is taken. | Login doesn't reveal accounts. Signup's message is a usability trade-off until email verification exists (see Security). |
| After a logout notice is shown, the "logged out on purpose" flag is cleared. | Bug fix: previously, opening a bookmark after logging out sent you to the dashboard instead of the bookmarked page. |
| Network failures show "Can't reach Life Admin right now…" instead of the raw "Failed to fetch". 5xx errors show a generic message. | Clear messages without leaking server details. |
| Unknown URLs inside the app show a "Page not found" page instead of silently redirecting. | Less confusing. |
| Server, shared schemas and auth were **not changed** in this pass. | Auth and isolation behaviour stays exactly as tested in Milestone 2 (re-verified with the regression script). |

### Milestone 2: Authentication & multi-user (2026-11-04)

| Decision | Why / trade-off |
|---|---|
| Login limits: **5 failures per IP + email** and **50 failures per IP** per 15 min. Successful logins and requests blocked with 429 don't count. | Counting per IP alone meant everyone behind one IP (including all accounts in dev, via the Vite proxy) shared 5 attempts. Counting per email alone would let anyone lock a victim out. Botnets spread across many IPs aren't covered yet (see Security). |
| `TRUST_PROXY` setting, off by default; `true` refused at startup. | Behind a reverse proxy, the real client IP has to come from `X-Forwarded-For`, but only from a proxy we trust; otherwise clients could fake their IP to avoid limits. |
| Signup limit: **10 attempts per IP per hour**, all attempts count. | Typical range is 3–10 per hour. Rejected attempts count because they're how someone would check which emails are registered. Real protection will be email verification and CAPTCHA. |
| Sessions: **30-day** expiry, extended on use after halfway, **hard cap of 90 days** after login. | Normal for a consumer productivity app. Without the cap, a session that keeps being used never ended. |
| After login: **return to the original page** if the user was sent to login (expired session, bookmark, deep link); **dashboard** if they logged out on purpose, signed up, or went to `/login` directly. The route guards make this decision in one place. | Standard behaviour. Keeping it in the guards removes a dependence on React update order. Paths are restricted to the app itself (no open redirects). |
| Server-side sessions in SQLite with an opaque token in an **HttpOnly, SameSite=Lax** cookie; only the token's **SHA-256 hash** is stored. Chosen over JWT. | Revocable (logout really ends the session), and the token can't be read by page scripts. A leaked database doesn't expose live sessions. Fits the same-origin setup (Vite proxy). |
| Password hashing with Node's built-in **scrypt** (N=2¹⁷, r=8, p=1), parameters stored with each hash. | OWASP-recommended, no native dependency (vs bcrypt/argon2). Parameters can be raised later. Costs ~128 MB and ~0.3s per hash. |
| Login with an unknown email still runs a password check against a throwaway hash; a single "Invalid email or password" message. | Response timing and wording don't reveal which emails are registered. |
| CSRF defence: SameSite=Lax cookie plus an **Origin header check** on writes. | Defence in depth without CSRF tokens. |
| Another user's task returns **404**, not 403. Owner comes from the session only; `user_id` in request bodies is stripped. | Doesn't reveal that the task exists; prevents reassigning ownership. |
| Existing tasks from before accounts moved to a **dev-only demo account**; new accounts start empty. | Kept existing data without leaving tasks without an owner. The demo account is never created in production. |
| Account details on an **Account** page (reached from the avatar/name in the sidebar), with a logout button there too. Email removed from the sidebar. | Keeps the sidebar uncluttered. |
| No new npm dependencies for auth (own cookie parser, rate limiter and scrypt wrapper). | Requirement for this milestone: no unnecessary libraries. |

### Milestone 1: MVP (2026-11-04)

| Decision | Why / trade-off |
|---|---|
| Tasks-page counts follow the selected category. | Each tab shows how many tasks you'd see if you clicked it. |
| Shared clock (`ClockProvider`) checks every minute and when the tab regains focus; only redraws when the hour or date changes. | Keeps the greeting, "Today/Overdue" labels and dashboard counts correct in a tab left open, without redrawing every minute. |
| In-app confirmation dialog (native `<dialog>`) instead of `window.confirm`. | Matches the theme; focus handling and Esc for free. Cancel is focused by default. |
| **zod 4** (upgraded from 3). | A high-severity advisory affected zod 3. Note: in zod 4, `.partial()` keeps `.default()` values, so the update schema is built from a base with no defaults (this caused a bug where PATCH reset fields). |
| **Node's built-in `node:sqlite`** instead of `better-sqlite3`. | No native compile step. Requires Node ≥ 22.13 and prints an "experimental" warning. Hidden behind a repository layer. |
| npm-workspaces monorepo: `shared/`, `server/`, `client/`; shared zod schemas are the single source of truth for types and validation. | Client and server can't drift apart. |
| Server organised by feature module: repository → service → routes. | Room to add future modules (inbox, calendar, documents, assistant) the same way. |
| Forward-only, numbered migrations in `server/src/db/migrations.ts`. | Simple and predictable; never edit shipped migrations. |
| Due dates are `YYYY-MM-DD` and optional. | Not every life-admin task has a deadline. |
