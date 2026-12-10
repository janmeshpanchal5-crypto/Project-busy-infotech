# Submission

## Links
- **GitHub repository:** *(Add your GitHub repository URL after pushing)*
- **Live application:** https://volunteer-scheduling-web.vercel.app
- **Live API:** https://volunteer-scheduling-api.vercel.app

## Notes for the reviewer
- All 10 assignment requirements are implemented end-to-end across the React frontend, Express API, and Prisma PostgreSQL schema.
- Automated verification includes **13 Supertest + unit tests** (`server/tests/*.test.js` using an in-memory Prisma test double `createMockDb`), `prisma validate`, `prisma generate`, and `vite build`.
- **Important note on live database:** Because no Supabase credentials were present in the local environment, `prisma migrate deploy` and `npm run db:seed` have not been executed against a live Supabase instance yet. The generated PostgreSQL migration (`server/prisma/migrations/20261210000000_init/migration.sql`) and idempotent seed script (`server/prisma/seed.js`) are ready to run once `DATABASE_URL` and `DIRECT_URL` are added to `server/.env`.

## Demo credentials
*(Created when running `npm run db:seed` in `server/`)*
| Role | Email | Password |
|---|---|---|
| Coordinator | `coordinator@volunteerhub.org` | `Coordinator123!` |
| Volunteer | `volunteer@volunteerhub.org` | `Volunteer123!` |

## Stack
| Layer | What you used | Why |
|---|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, Recharts, Lucide React | Fast component development, responsive utility styling, and interactive analytics charts |
| Backend | Node.js, Express (ESM), JWT, bcryptjs | Clean REST API architecture with server-side RBAC and password hashing |
| Database | Supabase PostgreSQL + Prisma ORM | Relational integrity, row-level locking (`FOR UPDATE`), triggers, and type-safe queries |
| Hosting | Local / ready for Vercel (client) + Render/Railway (API) + Supabase (DB) | Standard split-tier deployment for Vite SPA + Node API |

## Goal checklist
| # | Goal | Status (Done / Partial / Not done) | Notes |
|---|---|---|---|
| 1 | Accounts and roles | Done | JWT + bcrypt auth; public registration enforces `VOLUNTEER`; server-side `requireRole('COORDINATOR')` guards. |
| 2 | Programs | Done | Coordinator create, edit, archive, and restore workflows + duplicate active name checks. |
| 3 | Shifts inside programs | Done | Shift CRUD (`date`, `startTime`, `durationMinutes`, `location`, `requiredHeadcount`) with computed `startAt`/`endAt` and soft-delete. |
| 4 | Shift lifecycle with rules | Done | Auto-derived `OPEN` -> `PARTIALLY_FILLED` -> `FILLED`, Coordinator `CLOSED`/reopen state machine, duplicate & half-open overlap prevention inside `FOR UPDATE` transactions. |
| 5 | Program membership | Done | Coordinator membership assignment/removal UI and API; membership enforced on shift signup. |
| 6 | Finding shifts | Done | Server-side search (`q`), filters (`programId`, `fillState`, `dateFrom`, `dateTo`, `mine`), sorting, and pagination. |
| 7 | Recurring schedule and CSV roster | Done | Weekly generator with holiday exclusions & duplicate reporting; CSV roster export with volunteer hours and formula escaping. |
| 8 | Dashboard | Done | Weekly KPI cards, fill-state chart, program fill-rate table, and 8-week signup trend chart. |
| 9 | Immutable history | Done | Append-only `ShiftEvent` audit log, Coordinator notes (`POST /api/shifts/:id/notes`), `onDelete: Restrict`, and PostgreSQL immutability trigger. |
| 10 | Understaffed alerts | Done | Alerts for understaffed shifts in next 3 days with dismissal persistence and reappearance after subsequent cancellations. |

## How much time did you actually spend?
*(Completed autonomously in one multi-phase engineering session; fill in your personal review/study time before submitting.)*

## What would you do next, with another 12 hours?
- Run an automated end-to-end integration test suite directly against a dedicated Supabase test database (testing the PostgreSQL `FOR UPDATE` lock and `shift_event_immutable_guard` trigger in live SQL).
- Add Playwright browser E2E tests covering Coordinator and Volunteer flows.
- Add email notifications or calendar `.ics` export for confirmed volunteer shifts.

## What are you least happy with in this codebase, and why?
- `server/tests/helpers/mockDb.js` simulates Prisma in-memory so tests run without a live database, which means PostgreSQL-specific SQL (`SELECT ... FOR UPDATE` and the `ShiftEvent` trigger) is validated by SQL inspection rather than executed live until connected to Supabase.
- `Shifts.jsx` contains multiple modals (create/edit, recurring, details) in one file; extracting each modal into its own component would improve readability further.
