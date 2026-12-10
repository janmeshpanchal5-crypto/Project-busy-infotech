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
- **Outcome:** `supertest` installed cleanly; ready for unit and HTTP integration tests.

### Decision 2: Generate a random local `JWT_SECRET` in `server/.env` while leaving Supabase `DATABASE_URL` unpopulated until user configuration
- **Context / Problem:** `server/.env` was absent from the scaffold, and no local PostgreSQL server or Supabase credentials exist in this workspace environment.
- **Chosen Approach:** Copy `.env.example` into `.env` files (both gitignored), generate a 48-byte hex `JWT_SECRET` locally, keep Supabase URL placeholders intact, and ensure Prisma schema validation, client generation, and service/API tests can run cleanly without needing hardcoded secrets.
- **Alternatives Rejected:**
  - Hardcoding a fallback `JWT_SECRET` in application code (security anti-pattern).
  - Switching Prisma datasource from PostgreSQL to SQLite to fake local DB runs (would diverge from the Supabase PostgreSQL requirement and break Postgres-specific SQL such as row locking).
- **Trade-offs:** `prisma migrate dev` against live Supabase requires the user to paste their Supabase `DATABASE_URL` and `DIRECT_URL` into `server/.env`, while we generate the exact SQL migration file and verify all business logic and HTTP routes via automated tests.
- **Outcome:** Environment stays faithful to Supabase PostgreSQL with zero leaked or hardcoded secrets.
