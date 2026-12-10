# Volunteer Scheduling System

Full-stack Volunteer Scheduling application built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **Prisma ORM**, **Supabase PostgreSQL**, **JWT authentication**, and **bcrypt**.

## Features Implemented

1. **Authentication & Role-Based Access (`COORDINATOR`, `VOLUNTEER`):** bcrypt password hashing, JWT bearer tokens, fail-fast `JWT_SECRET`, and server-side RBAC middleware (`authenticate`, `requireRole`).
2. **Program Management:** Create, edit, archive, and restore volunteer programs with duplicate active-name checks.
3. **Shift CRUD:** Create, edit, and soft-delete shifts (`date`, `startTime`, `durationMinutes`, `location`, `requiredHeadcount`) with computed UTC `startAt`/`endAt` intervals.
4. **Shift Lifecycle & Conflict Guards:** Automatic `OPEN` -> `PARTIALLY_FILLED` -> `FILLED` derivation, Coordinator `CLOSED`/reopen state machine, transactional `SELECT ... FOR UPDATE` signup locking, duplicate signup prevention, and half-open `[startAt, endAt)` overlap rejection.
5. **Program Membership:** Coordinator-managed program memberships enforced server-side on shift signups.
6. **Server-Side Search, Filtering, Sorting & Pagination:** Query shifts by search term (`q`), program, fill state, date range, `mine`, sort field/direction, and page/limit.
7. **Recurring Weekly Shifts & CSV Export:** Generate weekly recurring shifts with holiday exclusions and duplicate detection/reporting; export CSV rosters with volunteer hours and CSV formula-injection escaping.
8. **Dashboard Analytics:** Weekly KPI cards, fill-state bar chart, program fill-rate breakdown, and 8-week signup area chart (`recharts`).
9. **Immutable Shift Activity History:** Append-only `ShiftEvent` audit feed (protected by `onDelete: Restrict` and a PostgreSQL `BEFORE UPDATE OR DELETE` trigger) plus Coordinator notes.
10. **Understaffed Alerts:** Automatic alerts for understaffed shifts starting within the next 3 days, supporting dismissal and automatic reappearance if a volunteer cancels afterward.

## Project Structure

- `client/` — React + Vite + Tailwind CSS v4 frontend
- `server/` — Express ESM API, Prisma schema, SQL migration, seed script, and `node:test` + `supertest` suite
- `docs/` — Engineering documentation (`architecture.md`, `schema.md`, `plan.md`, `decisions.md`, `ai-prompts.md`)

## Setup & Running Locally

### 1. Configure Supabase Environment Variables
Edit `server/.env` (created from `server/.env.example`) and add your Supabase PostgreSQL URLs:
```env
PORT=5000
DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres"
JWT_SECRET="already-generated-or-your-long-random-secret"
CLIENT_URL="http://localhost:5173"
```
Verify `client/.env` points to your API (`VITE_API_URL=http://localhost:5000`).

### 2. Apply Database Migration & Seed Demo Data
```bash
cd server
npm install
npm run prisma:generate
npm run prisma:deploy
npm run db:seed
```

### 3. Start Backend & Frontend
```bash
# Terminal 1 (API)
cd server
npm run dev

# Terminal 2 (Client)
cd client
npm install
npm run dev
```

### 4. Run Tests & Production Build
```bash
# Backend integration & unit tests (13 tests)
cd server
npm test

# Frontend production bundle
cd client
npm run build
```

## Demo Credentials (created by `npm run db:seed`)

| Role | Email | Password |
|---|---|---|
| Coordinator | `coordinator@volunteerhub.org` | `Coordinator123!` |
| Volunteer | `volunteer@volunteerhub.org` | `Volunteer123!` |
