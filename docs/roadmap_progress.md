# Roadmap Progress

Status log for [roadmap.md](roadmap.md). Each phase records what was done, how to test it, and any remarks/gotchas.

---

## Phase 0 — Project Setup — ✅ Done (local, not yet deployed)

**Objective:** deployed, empty Next.js app talking to a live Neon database, with auth working.

### What was done

- Scaffolded **Next.js 15.5.22** (App Router, TypeScript, Tailwind v4) via `create-next-app`.
- Initialized **shadcn/ui** (Nova preset, radix base) and added: `button`, `input`, `label`, `card`, `sidebar`, `sheet`, `tooltip`, `skeleton`, `separator`, `dropdown-menu`, `avatar`.
- Pinned **Prisma 6** (spec schema uses `prisma-client-js` + `directUrl`, which Prisma 7 removed).
- Added **iron-session** (30-day persistent cookie), **bcryptjs** (password verify), **zod** (login body validation).
- Files created:
  - `lib/auth/session.ts` — iron-session options + `getSession()` / `isLoggedIn()`
  - `lib/auth/password.ts` — bcrypt compare against `APP_PASSWORD_HASH`
  - `lib/db/prisma.ts` — Prisma client singleton
  - `middleware.ts` — protects every route except `/login`, `/api/auth/*`, `/api/cron/*`; 401 JSON for APIs, redirect to `/login` for pages
  - `app/api/auth/login/route.ts` — 500ms delay on every attempt (brute-force mitigation)
  - `app/api/auth/logout/route.ts`
  - `app/login/page.tsx` — centered password card
  - `app/(dashboard)/layout.tsx` + `components/app-sidebar.tsx` — auth-gated shell with sidebar (Dashboard / Jobs / Settings / Sign out)
  - `app/(dashboard)/dashboard/page.tsx`, `jobs/page.tsx`, `settings/page.tsx` — "Coming soon" shells
  - `prisma/schema.prisma` — `Settings` + `Profile` models (per spec §4.2)
  - `prisma/seed.ts` — seeds one row each (`id = 1`)
  - `prisma/migrations/20260806180000_init/migration.sql` — initial migration (pre-generated, not yet applied)
  - `.env.example` — full env var reference from spec §13
- `npm run lint`, `npm run build`, and `tsc --noEmit` all pass.

### Acceptance criteria status

| Criterion | Status |
| --------- | ------ |
| Visiting any authenticated route while logged out redirects to `/login` | ✅ verified (307 → `/login`) |
| Correct password logs in and sets a persistent session | ✅ verified (200 + 30-day cookie) |
| Wrong password shows an error and does not set a cookie | ✅ verified (401, no cookie) |
| App live on a `*.vercel.app` URL | ⏳ not yet — needs Vercel deploy |

### How to test locally

1. Make sure `.env` exists (copy from `.env.example`) with real values. For local testing only:
   - `DATABASE_URL` / `DIRECT_URL` are only needed to apply migrations (see Database below) — auth works without them.
   - `APP_PASSWORD_HASH` must be a bcrypt hash; the current local dev password is **`looky-admin`**.
2. Install + run:

   ```bash
   npm install
   npm run dev
   ```

3. Open `http://localhost:3000`:
   - Any route (e.g. `/dashboard`) redirects to `/login` when logged out.
   - Password: **`looky-admin`** → redirects to `/dashboard` (empty "Coming soon" shell with sidebar).
   - Wrong password shows "Invalid password".
   - "Sign out" in the sidebar logs you out and returns you to `/login`.

   The password lives in `APP_PASSWORD_HASH` (a bcrypt hash, never plaintext). To change it:

   ```bash
   node -e "console.log(require('bcryptjs').hashSync('your-new-password', 10))"
   ```

   and replace the hash in `.env` / Vercel env vars.

### Database — pending actions

- A real **Neon** project is still needed. Copy the pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings into `.env`.
- The initial migration file already exists but has **not been applied** to any database yet. Apply it locally (or on Vercel with `migrate deploy`):

  ```bash
  npx prisma migrate dev   # local dev — creates/keeps DB in sync
  # or, on Vercel:
  npx prisma migrate deploy -- --no-hint # uses DIRECT_URL
  ```

  Then seed the default rows (Settings + Profile, both `id = 1`):

  ```bash
  npx prisma db seed
  ```

- Nothing in Phase 0's auth flow touches the database, so the app runs and is testable without migrations applied.

### Remarks / gotchas

- **bcrypt `$` escaping:** Next.js's env loader expands `$VAR` inside `.env` values, which silently truncates a bcrypt hash and makes every login 401. Every `$` in `APP_PASSWORD_HASH` must be escaped as `\$`. Documented in `.env.example`. This was a real bug found and fixed during this phase.
- Prisma 6 is pinned on purpose — the spec schema (`prisma-client-js` generator, `directUrl` in the datasource block) is incompatible with Prisma 7.
- `vercel.json` and `.github/workflows/check.yml` are intentionally deferred to Phase 1 (they concern the cron route, which doesn't exist yet).
- `Secure` cookie flag is on in production — logins over plain `http` locally will still work because local dev uses `next dev` (development mode). `next start` in production mode over `http://localhost` will reject the cookie in a browser; that's expected.
