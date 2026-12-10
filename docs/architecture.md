# Architecture

## Moving Pieces

The application is split into two independent packages backed by a managed PostgreSQL database:

1. **React + Vite Client (`client/`):**
   - Styled with Tailwind CSS v4 (`@tailwindcss/vite`) and icons from `lucide-react`.
   - Uses `react-router-dom` with lazy-loaded route chunks (`Dashboard`, `Programs`, `Shifts`, `Volunteers`, `Alerts`, `Activity`) wrapped inside `AuthProvider` and `ProtectedRoute`.
   - Charts on `Dashboard.jsx` are rendered with `recharts` (`BarChart` for shift fill states and `AreaChart` for 8-week signup trends).
   - Communicates with the REST API through `client/src/services/api.js` (`apiRequest` and `apiDownload`), automatically attaching `Authorization: Bearer <token>` from `localStorage`.

2. **Node.js + Express API (`server/`):**
   - `server/index.js` validates `JWT_SECRET` at startup and launches the Express app factory `createApp({ db })` defined in `server/app.js`.
   - **Middleware (`server/middleware/auth.middleware.js`):** Verifies JWT signatures, reloads the active user from PostgreSQL, attaches `req.user`, and enforces server-side RBAC (`requireRole('COORDINATOR')`).
   - **Controllers (`server/controllers/`):** Thin HTTP adapters wrapped in `asyncHandler` that parse inputs and return JSON or CSV responses.
   - **Services (`server/services/`):** Encapsulate business rules, Prisma transactions, row locking, lifecycle validation, recurring schedule generation, CSV formula escaping, analytics aggregation, and alert reappearance checks.

3. **Prisma ORM + Supabase PostgreSQL (`server/prisma/`):**
   - Defined in `server/prisma/schema.prisma` with an initial SQL migration (`server/prisma/migrations/20261210000000_init/migration.sql`).
   - Uses `DATABASE_URL` (pooled connection) for runtime queries and `DIRECT_URL` (direct port 5432 connection) for Prisma migrations.
   - Enforces data integrity at both the ORM/service layer and database layer (`CHECK` constraints on `Shift`, `UNIQUE` constraints on memberships/signups/dismissals, and a PostgreSQL `BEFORE UPDATE OR DELETE` trigger on `ShiftEvent`).

---

## Request Path (End-to-End Example: Volunteer Claiming a Shift)

When a Volunteer clicks **Sign Up** on an open shift in `Shifts.jsx`:

1. **Client (`Shifts.jsx` -> `api.js`):** Sends `POST /api/shifts/:id/signup` with header `Authorization: Bearer <jwt>`.
2. **Authentication (`auth.middleware.js`):** `authenticate` verifies the JWT using `JWT_SECRET`, loads the user (`id`, `name`, `email`, `role`) from `User`, and attaches `req.user`. Invalid/missing tokens stop here with `401`.
3. **Transaction & Row Lock (`shift.service.js -> signupForShift`):** Opens `db.$transaction(async (tx) => ...)` and executes `SELECT id FROM "Shift" WHERE id = $1 FOR UPDATE` so concurrent signups for the same shift serialize safely.
4. **Domain Validation & Authorization:**
   - Verifies the shift exists (`deletedAt IS NULL`), its `Program` is not archived, and `fillState !== 'CLOSED'`.
   - Checks `ProgramMembership` for `(req.user.id, shift.programId)` — returns `403` if not a member.
   - Checks `Signup` for duplicate `(shiftId, userId)` (`409`) and compares current signup count against `requiredHeadcount` (`409` if full).
   - Queries `Signup` joined to `Shift` for any non-deleted shift of the user satisfying `existing.startAt < target.endAt AND existing.endAt > target.startAt` (`409` if overlapping; back-to-back shifts pass).
5. **Persistence & Audit:**
   - Inserts the `Signup` row.
   - Calls `deriveFillState` (`OPEN` -> `PARTIALLY_FILLED` -> `FILLED`) and updates `Shift.fillState` if changed.
   - Appends immutable `ShiftEvent` rows (`SIGNUP_ADDED`, plus `STATUS_CHANGED` if `fillState` changed).
6. **Response:** Transaction commits; controller returns `201 { shift }` with updated `signupCount`, `spotsRemaining`, `fillState`, and `isSignedUp: true`.

---

## Runtime & Deployment

| Layer | Local Runtime | Production Target | Required Environment Variables |
|---|---|---|---|
| Frontend | Vite dev server (`http://localhost:5173`) | Vercel / Netlify / Cloudflare Pages | `VITE_API_URL` |
| Backend | Node.js Express (`http://localhost:5000`) | Render / Railway / Fly.io | `PORT`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `CLIENT_URL` |
| Database | PostgreSQL (via Supabase) | Supabase PostgreSQL | Managed connection strings |

---

## Deliberately Not Built

- **Password reset / email verification emails:** Out of scope (no SMTP provider configured).
- **Self-serve Coordinator registration:** Public `/api/auth/register` intentionally restricts new accounts to `VOLUNTEER` to prevent privilege escalation; Coordinators are seeded or promoted by an existing Coordinator.
- **Hard deletion of shifts with history:** Shifts are soft-deleted (`deletedAt`) so immutable `ShiftEvent` records with `onDelete: Restrict` are never orphaned or destroyed.
- **External push/SMS notifications:** Understaffed alerts are surfaced in-app on the Dashboard badge and `/alerts` view.
