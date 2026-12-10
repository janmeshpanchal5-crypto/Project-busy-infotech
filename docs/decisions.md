# Engineering Decisions

This log records actual architectural and implementation decisions, trade-offs, and reversals as they occurred during development.

---

### Decision 1: Keep `server/` and `client/` as separate Node packages with ESM and `node:test`
- **Context / Problem:** The scaffold separates `client/` (Vite + React + Tailwind v4) and `server/` (Express + Prisma ESM) with no test runner configured yet.
- **Chosen Approach:** Keep the two-package layout untouched and use Node.js's built-in `node:test` + `node:assert/strict` alongside `supertest` on the server instead of adding a heavy Jest/Babel ESM transform setup.
- **Alternatives Rejected:**
  - Installing Jest with experimental ESM flags or `ts-jest`.
  - Merging `client` and `server` into a monorepo workspace rewrite.
- **Trade-offs:** `node:test` runs natively on Node 26 with zero ESM config friction and fast startup, though it has a smaller assertion/mocking surface than Jest (mitigated cleanly with dependency injection / modular service layers).
- **Outcome:** `supertest` installed cleanly; 13 automated tests execute in under 2 seconds.

### Decision 2: Generate a random local `JWT_SECRET` in `server/.env` while leaving Supabase `DATABASE_URL` unpopulated until user configuration
- **Context / Problem:** `server/.env` was absent from the scaffold, and no local PostgreSQL server or Supabase credentials exist in this workspace environment.
- **Chosen Approach:** Copy `.env.example` into `.env` files (both gitignored), generate a 48-byte hex `JWT_SECRET` locally, keep Supabase URL placeholders intact, and ensure Prisma schema validation, client generation, and service/API tests can run cleanly without needing hardcoded secrets.
- **Alternatives Rejected:**
  - Hardcoding a fallback `JWT_SECRET` in application code (security anti-pattern).
  - Switching Prisma datasource from PostgreSQL to SQLite to fake local DB runs (would diverge from the Supabase PostgreSQL requirement and break Postgres-specific SQL such as row locking).
- **Trade-offs:** `prisma migrate deploy` against live Supabase requires the user to paste their Supabase `DATABASE_URL` and `DIRECT_URL` into `server/.env`, while we generated the exact SQL migration file and verified all business logic and HTTP routes via automated tests.
- **Outcome:** Environment stays faithful to Supabase PostgreSQL with zero leaked or hardcoded secrets.

### Decision 3: Add computed `startAt`/`endAt` timestamps, soft-delete (`deletedAt`) on `Shift`, and `AlertDismissal`
- **Context / Problem:** The starter schema stored only `Shift.date` + `Shift.startTime` (`String`), set `ShiftEvent.shift` to `onDelete: Restrict`, and lacked any table to track dismissed understaffed alerts.
- **Chosen Approach:**
  1. Add `startAt` and `endAt` (`DateTime`) alongside `date` and `startTime`, plus DB `CHECK` constraints (`durationMinutes > 0`, `requiredHeadcount > 0`, `endAt > startAt`).
  2. Add `deletedAt` to `Shift` for soft-deletion so `ShiftEvent` remains strictly immutable with `onDelete: Restrict` and a PostgreSQL `BEFORE UPDATE OR DELETE` trigger.
  3. Add `AlertDismissal` with `(shiftId, userId)` unique key and `dismissedAt` timestamp, compared against `ShiftEvent(SIGNUP_CANCELLED).createdAt` for reappearance.
- **Alternatives Rejected:**
  - Computing shift end times in JS on every shift row for overlap queries (cannot use DB indexes and breaks across midnight).
  - Changing `ShiftEvent.shift` to `onDelete: Cascade` (would silently destroy immutable audit logs when a shift is deleted).
- **Trade-offs:** Slightly more columns on `Shift` (`startAt`, `endAt`, `deletedAt`), requiring every shift query to filter `deletedAt: null` and keep `startAt`/`endAt` synchronized in `shift.service.js`.
- **Outcome:** `prisma validate`, `prisma generate`, and `prisma migrate diff` all succeeded cleanly.

### Decision 4: Enforce `VOLUNTEER`-only public registration and fail-fast `JWT_SECRET`
- **Context / Problem:** Accepting a `role` field on `/api/auth/register` would allow privilege escalation to `COORDINATOR`, and falling back to a default JWT secret string is unsafe in production.
- **Chosen Approach:** Public `/api/auth/register` always assigns `VOLUNTEER`; only existing Coordinators can update roles via `PATCH /api/auth/users/:id/role` (and cannot self-demote). `getJwtSecret()` throws if `JWT_SECRET` is missing or shorter than 16 characters.
- **Alternatives Rejected:**
  - Allowing role selection on the signup form (insecure for production; demo Coordinator login is provided via seed instead).
- **Trade-offs:** Initial Coordinator account must be seeded (`npm run db:seed`) or promoted in DB.
- **Outcome:** Verified via Supertest tests that `role: 'COORDINATOR'` in registration payload is ignored and Volunteers receive `403` on Coordinator routes.

### Decision 5: Half-open interval overlap check and PostgreSQL `FOR UPDATE` row lock for signups
- **Context / Problem:** Two volunteers clicking "Sign Up" concurrently on the last open spot could exceed `requiredHeadcount`, and adjacent shifts (e.g. 09:00–11:00 and 11:00–13:00) should be allowed while overlapping shifts (09:00–11:00 and 10:30–12:00) must be blocked.
- **Chosen Approach:** Wrap signup and cancellation in `prisma.$transaction`, execute `SELECT id FROM "Shift" WHERE id = $1 FOR UPDATE` to serialize concurrent modifications on that shift, and query overlapping signups with strict half-open interval math (`existing.startAt < target.endAt AND existing.endAt > target.startAt`).
- **Alternatives Rejected:**
  - Checking signup count outside a transaction (vulnerable to race conditions).
  - Using `<=` / `>=` comparison (would wrongly block back-to-back shifts).
- **Trade-offs:** Slightly higher lock contention per single shift row during simultaneous signups (negligible at volunteer scale).
- **Outcome:** Tested duplicate signups, over-capacity, membership enforcement, lifecycle transitions, and back-to-back vs overlapping windows in `tests/shifts.test.js`.

### Decision 6: Derive alert reappearance by comparing `AlertDismissal.dismissedAt` against immutable `ShiftEvent` cancellation timestamps (reversing an earlier `boolean` flag idea)
- **Context / Problem:** Understaffed alerts within the next 3 days must be dismissible by a Coordinator, yet reappear automatically if a volunteer cancels a signup on that shift afterward.
- **Chosen Approach:** Store only `{ shiftId, userId, dismissedAt }` in `AlertDismissal`, and evaluate `latestCancellation.createdAt > dismissal.dismissedAt` at query time against `ShiftEvent(SIGNUP_CANCELLED)`.
- **Alternatives Rejected (initial idea reversed):** Initially considered adding a mutable `isDismissed` boolean flag on `Shift` or `AlertDismissal` that `cancelSignup` would have to locate and reset for every Coordinator. Reversed that design because coupling `cancelSignup` to per-user alert rows violates separation of concerns and misses newly added Coordinators.
- **Trade-offs:** Alert queries read recent `ShiftEvent` rows for upcoming 3-day shifts (already a tiny bounded window), keeping cancellation logic completely decoupled from dismissal state.
- **Outcome:** Verified in `tests/insights.test.js` that dismissing hides the alert and a subsequent cancellation causes `reappearedAfterCancellation: true` to resurface it cleanly.

### Decision 7: Route-level code-splitting with `React.lazy` and HTTP security headers
- **Context / Problem:** Bundling `recharts` eagerly into the main entry chunk triggered Vite's >500 kB chunk warning (`779 kB`), and Express emitted `X-Powered-By` by default.
- **Chosen Approach:** Lazy-load authenticated route pages in `client/src/App.jsx` via `React.lazy` + `Suspense`, disable `x-powered-by`, and set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer` in `server/app.js`.
- **Trade-offs:** Brief loading fallback on first navigation to `/`, while initial bundle drops to ~279 kB (`89 kB` gzipped) with zero build warnings.
- **Outcome:** Verified clean `vite build` output and security header assertions in `tests/security.test.js`.

### Decision 8: Isolate tables in a dedicated `volunteer_hub` PostgreSQL schema on Supabase
- **Context / Problem:** Inspecting the connected Supabase project `volunteer-scheduler` (`dcmhnkzzvlgyndlciqnh`) revealed an existing `public` schema from `2026-12-09` with 8 tables and 1 user row (`testvolunteer@example.com`). Overwriting `public` would violate Rule 2 (*Preserve working code and existing database data*).
- **Chosen Approach:** Scope all Prisma models and enums to `@@schema("volunteer_hub")`, apply the migration and seed data inside `volunteer_hub` via Supabase MCP, and qualify the raw row-lock query (`SELECT id FROM "volunteer_hub"."Shift" ... FOR UPDATE`).
- **Alternatives Rejected:**
  - Dropping or resetting `public` tables (destructive to existing DB state).
  - Creating a second Supabase project unnecessarily.
- **Trade-offs:** Requires Prisma queries and `FOR UPDATE` SQL to target `volunteer_hub`, while preserving `public` untouched.
- **Outcome:** Applied migration and seeded 4 users, 4 programs, 6 memberships, 6 shifts, 9 signups, and 9 immutable `ShiftEvent` rows in `volunteer_hub` while keeping `public.User` (`1` row) intact.
