# Project Plan

## Implementation Order & Rationale

We follow a 12-phase build sequence so foundational invariants (schema, auth, authorization) are locked in before dependent features:

1. **Phase 1 — Project audit & environment setup:** Inspect scaffold, initialize Git, install dependencies, configure `.env` templates and test runner.
2. **Phase 2 — Database schema & migrations:** Complete constraints, enums, indexes, `AlertDismissal` model, and `startAt`/`endAt` timestamps before writing queries.
3. **Phase 3 — Authentication & authorization:** Implement bcrypt password hashing, JWT issuance/verification, `authenticate` and `requireRole` middleware, and auth UI.
4. **Phase 4 — Program management & membership:** Implement Coordinator program CRUD (create, edit, archive, restore) and program membership management.
5. **Phase 5 — Shift management & lifecycle rules:** Implement shift CRUD, automatic `fillState` derivation (`OPEN` -> `PARTIALLY_FILLED` -> `FILLED`), and `CLOSED` transition guards.
6. **Phase 6 — Signup & overlap prevention:** Implement transactional shift signup/cancellation with PostgreSQL row locks (`SELECT ... FOR UPDATE`), duplicate prevention, and interval overlap checks.
7. **Phase 7 — Server-side search & pagination:** Add backend search, filtering, sorting, and pagination on `/api/shifts` with responsive frontend controls.
8. **Phase 8 — Recurring schedules & CSV export:** Implement weekly shift generation with holiday exclusions and duplicate reporting, plus CSV roster export with volunteer hours.
9. **Phase 9 — Dashboard & analytics:** Add `/api/dashboard` metrics (weekly summary, fill-state breakdown, program breakdown, 8-week signup trend) and Recharts visualizations.
10. **Phase 10 — History & alerts:** Implement immutable `ShiftEvent` audit feed, coordinator notes, and 3-day understaffed alerts with dismissal and cancellation-triggered reappearance.
11. **Phase 11 — Testing, security & deployment:** Write unit + HTTP integration tests for all business rules, audit security/error handling, verify production build, and prepare deployment config.
12. **Phase 12 — Documentation & submission:** Finalize `docs/*.md`, `README.md`, and `SUBMISSION.md`.

## Work Log & Estimates vs. Actual

| Phase | Planned Scope | Status | Notes |
|---|---|---|---|
| Phase 1 | Audit scaffold, git init, npm install, `.env`, test setup | Completed | Installed server (165 pkgs incl. `supertest`) and client (86 pkgs); generated Prisma Client v6.19.3; local PostgreSQL not installed (`DATABASE_URL` awaits Supabase connection string). |
| Phase 2 | Schema review, migrations, seed script | Completed | Added `ShiftEventType`, `startAt`/`endAt`, `deletedAt`, `AlertDismissal`, SQL migration with DB immutability trigger, and idempotent `seed.js`. |
| Phase 3 | Auth & roles | Completed | Added bcrypt hashing, JWT auth + `requireRole` middleware, `/api/auth/*`, `AuthContext`, `Login` & `ProtectedRoute`; 3/3 auth tests pass. |
| Phase 4 | Programs & membership | Completed | Added program CRUD, archive/restore, membership management, `Programs.jsx` & `Volunteers.jsx`; 5/5 tests pass. |
| Phase 5 | Shift CRUD & lifecycle | Completed | Added shift CRUD, `shiftDates.js` UTC window parser, strict `OPEN`/`PARTIALLY_FILLED`/`FILLED`/`CLOSED` state machine, and soft-delete. |
| Phase 6 | Transactional signup & overlap checks | Completed | Added `SELECT ... FOR UPDATE` transactional signup/cancel, duplicate guard, membership check, and half-open `[startAt, endAt)` overlap check; 7/7 tests pass. |
| Phase 7 | Server-side search, filter, sort, pagination | Completed | Added search/filter/sort/pagination on `GET /api/shifts` and filter controls on `Shifts.jsx`. |
| Phase 8 | Recurring generator & CSV export | Completed | Added weekly recurring generation with holiday exclusions & duplicate reporting, plus CSV roster export with volunteer hours and formula-injection escaping; 9/9 tests pass. |
| Phase 9 | Dashboard analytics & charts | Completed | Added `/api/dashboard` metrics (weekly cards, fill-state breakdown, program fill rates, 8-week signup buckets) and Recharts charts on `Dashboard.jsx`. |
| Phase 10 | Immutable history & understaffed alerts | Completed | Added `/api/activity`, `POST /api/shifts/:id/notes`, `/api/alerts`, `/api/alerts/:shiftId/dismiss` with cancellation-triggered reappearance, `Alerts.jsx`, and `Activity.jsx`; 11/11 tests pass. |
| Phase 11 | Automated tests & security hardening | Pending | |
| Phase 12 | Final docs & submission checklist | Pending | |

## Tests Performed
- Phase 1: Verified `node -v` (`v26.14.0`), `npm -v` (`11.21.3`), `prisma generate` succeeds, and `git status` excludes `.env`.

## Scope Cuts (If Needed)
- None planned; all 10 assignment requirements are in scope.
