# Database Schema

This document describes the PostgreSQL schema (`volunteer_hub`) managed by Prisma in [schema.prisma](file:///C:/Users/LOQ/.gemini/antigravity/scratch/volunteer-scheduling-scaffold/server/prisma/schema.prisma) and [migration.sql](file:///C:/Users/LOQ/.gemini/antigravity/scratch/volunteer-scheduling-scaffold/server/prisma/migrations/20261210000000_init/migration.sql), deployed to Supabase project `volunteer-scheduler` while preserving existing `public` tables.

---

## Tables, Columns, and Types

### `User`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT` (PK) | CUID |
| `name` | `TEXT` | Required display name |
| `email` | `TEXT` (`UNIQUE`) | Lowercased email |
| `passwordHash` | `TEXT` | bcrypt hash (never returned in API responses) |
| `role` | `Role` (`COORDINATOR` \| `VOLUNTEER`) | Defaults to `VOLUNTEER` |
| `createdAt`, `updatedAt` | `TIMESTAMP(3)` | Audit timestamps |

### `Program`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT` (PK) | CUID |
| `name` | `TEXT` | Program title |
| `description` | `TEXT?` | Optional overview |
| `isArchived` | `BOOLEAN` | Soft archive flag (`false` by default) |
| `archivedAt` | `TIMESTAMP(3)?` | Populated when archived; cleared on restore |
| `createdAt`, `updatedAt` | `TIMESTAMP(3)` | Audit timestamps |

### `ProgramMembership`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT` (PK) | CUID |
| `userId` | `TEXT` (FK -> `User.id`) | `ON DELETE CASCADE` |
| `programId` | `TEXT` (FK -> `Program.id`) | `ON DELETE CASCADE` |
| `createdAt` | `TIMESTAMP(3)` | Membership join timestamp |

### `Shift`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT` (PK) | CUID |
| `programId` | `TEXT` (FK -> `Program.id`) | `ON DELETE CASCADE` |
| `date` | `TIMESTAMP(3)` | Shift calendar date normalized to UTC midnight |
| `startTime` | `TEXT` | 24-hour `"HH:MM"` string |
| `durationMinutes` | `INTEGER` | Positive integer (`CHECK > 0`) |
| `startAt` | `TIMESTAMP(3)` | Computed UTC start timestamp (`date` + `startTime`) |
| `endAt` | `TIMESTAMP(3)` | Computed UTC end timestamp (`CHECK > startAt`) |
| `location` | `TEXT` | Physical or virtual venue |
| `requiredHeadcount` | `INTEGER` | Positive integer (`CHECK > 0`) |
| `fillState` | `ShiftFillState` | `OPEN`, `PARTIALLY_FILLED`, `FILLED`, or `CLOSED` |
| `closedAt` | `TIMESTAMP(3)?` | Set when closed by Coordinator |
| `deletedAt` | `TIMESTAMP(3)?` | Soft-delete timestamp preserving immutable `ShiftEvent` rows |
| `createdAt`, `updatedAt` | `TIMESTAMP(3)` | Audit timestamps |

### `Signup`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT` (PK) | CUID |
| `shiftId` | `TEXT` (FK -> `Shift.id`) | `ON DELETE CASCADE` |
| `userId` | `TEXT` (FK -> `User.id`) | `ON DELETE CASCADE` |
| `createdAt` | `TIMESTAMP(3)` | Used for 8-week signup analytics |

### `ShiftEvent` (Immutable Activity Log)
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT` (PK) | CUID |
| `shiftId` | `TEXT` (FK -> `Shift.id`) | `ON DELETE RESTRICT` |
| `actorId` | `TEXT?` (FK -> `User.id`) | `ON DELETE SET NULL` |
| `eventType` | `ShiftEventType` | `CREATED`, `RECURRING_CREATED`, `UPDATED`, `STATUS_CHANGED`, `SIGNUP_ADDED`, `SIGNUP_CANCELLED`, `COORDINATOR_NOTE`, `CLOSED`, `REOPENED`, `DELETED` |
| `oldState`, `newState` | `TEXT?` | Lifecycle state before/after action |
| `note` | `TEXT?` | Human-readable context or coordinator note |
| `metadata` | `JSONB?` | Structured diff/details |
| `createdAt` | `TIMESTAMP(3)` | Append-only event timestamp |

### `AlertDismissal`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT` (PK) | CUID |
| `shiftId` | `TEXT` (FK -> `Shift.id`) | `ON DELETE CASCADE` |
| `userId` | `TEXT` (FK -> `User.id`) | `ON DELETE CASCADE` |
| `dismissedAt` | `TIMESTAMP(3)` | Compared against `ShiftEvent(SIGNUP_CANCELLED).createdAt` to trigger reappearance |

---

## Relationships
- **One-to-Many:**
  - `Program` -> `Shift` (one program has many shifts)
  - `Shift` -> `ShiftEvent` (one shift has an append-only event stream)
  - `User` -> `ShiftEvent` (optional actor reference)
- **Many-to-Many (via explicit join tables):**
  - `User` <-> `Program` via `ProgramMembership` (`@@unique([userId, programId])`)
  - `User` <-> `Shift` via `Signup` (`@@unique([shiftId, userId])`)
  - `User` <-> `Shift` (dismissals) via `AlertDismissal` (`@@unique([shiftId, userId])`)

---

## Unique Constraints & Indexes
- **Unique constraints:** `User(email)`, `ProgramMembership(userId, programId)`, `Signup(shiftId, userId)`, `AlertDismissal(shiftId, userId)`.
- **Indexes:**
  - `Program(isArchived, name)` — active/archived listing
  - `ProgramMembership(programId)`, `ProgramMembership(userId)` — fast membership lookups
  - `Shift(programId, date)`, `Shift(deletedAt, fillState, startAt)`, `Shift(deletedAt, startAt)`, `Shift(programId, deletedAt, date, startTime)` — server-side filter/sort, 3-day alert window, and recurring duplicate checks
  - `Signup(userId)`, `Signup(createdAt)` — volunteer overlap checks and 8-week signup chart
  - `ShiftEvent(shiftId, createdAt)`, `ShiftEvent(eventType, createdAt)` — chronological history and cancellation alert checks
  - `AlertDismissal(userId, dismissedAt)` — coordinator alert filtering

---

## Application-Level & Database Invariants
1. **Immutability of `ShiftEvent`:** Enforced in application code (no update/delete methods), via `onDelete: Restrict` on `Shift`, and via PostgreSQL trigger `shift_event_immutable_guard` (`BEFORE UPDATE OR DELETE`).
2. **Soft-Delete on `Shift`:** Because `ShiftEvent` uses `onDelete: Restrict`, deleting a shift sets `deletedAt` instead of hard-deleting the row, preserving full audit history.
3. **Derived `fillState`:** When a shift is not `CLOSED`, `fillState` is always derived inside the same transaction as `0 -> OPEN`, `0 < count < requiredHeadcount -> PARTIALLY_FILLED`, `count >= requiredHeadcount -> FILLED`.
4. **Concurrency-Safe Signups:** Signups acquire a row lock (`SELECT ... FOR UPDATE`) on the target `Shift` inside `prisma.$transaction`, re-verify membership, `fillState !== CLOSED`, capacity, and interval overlap (`existing.startAt < target.endAt AND existing.endAt > target.startAt`).
5. **Alert Reappearance:** An alert dismissed at `dismissedAt` automatically becomes visible again whenever a `SIGNUP_CANCELLED` event exists for that shift with `createdAt > dismissedAt`.

---

## Denormalization & 100x Scale Bottlenecks
- **Intentional Denormalization:**
  - `Shift.fillState` is persisted alongside `Signup` rows so server-side filtering/sorting by fill state is a single indexed query rather than a `GROUP BY COUNT(*)` join on every request.
  - `Shift.startAt` and `Shift.endAt` duplicate `date + startTime + durationMinutes` into indexed UTC timestamps for fast range and overlap queries.
- **Likely Bottlenecks at 100x Volume (e.g., ~500k shifts / ~2M signups):**
  - `ShiftEvent` table growth: offset pagination and `COUNT(*)` queries slow down; mitigate with cursor/keyset pagination (`createdAt, id`) and table partitioning by year/month.
  - Overlap check per signup: currently checks all active signups for one user (small per user, fast via `Signup_userId_idx`, and can be further narrowed with `Shift.endAt > now`).
  - `ILIKE '%query%'` search on `location`/`program.name`: sequential scan at large scale; mitigate with PostgreSQL `pg_trgm` GIN indexes.
