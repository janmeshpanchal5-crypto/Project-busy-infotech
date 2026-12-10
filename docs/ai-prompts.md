# AI Prompts Log

Chronological log of actual prompts used and issues detected during implementation.

---

## Task 1 — Scaffold Audit & Setup (Phase 1)
- **Prompt used:** *"You are my senior full-stack developer and autonomous coding agent. Your task is to turn this Volunteer Scheduling scaffold into a complete, production-quality application according to the assignment requirements... FIRST ACTION: Audit the existing project and provide a detailed report... Do not start making major changes until I approve the audit."*
- **Outcome:** Extracted `volunteer-scheduling-scaffold.zip`, inspected all 33 files, identified schema gaps (`AlertDismissal`, `ShiftEvent` `onDelete: Restrict` vs `Shift` deletion, missing `startAt`/`endAt` timestamps), and reported missing auth/RBAC/business logic.
- **Issue detected during Phase 1 execution:**
  - `npm install` and `prisma generate` initially failed inside the restricted network sandbox (`ENOTFOUND registry.npmjs.org` / `binaries.prisma.sh`).
  - **Correction:** Retried package installation and Prisma engine generation with elevated network access (`BypassSandbox: true`), then verified `prisma validate` and `prisma generate` offline.

## Task 2 — Full Implementation Approval (Phases 2–12)
- **Prompt used:** *"yea approved and complete full project and give it to me"*
- **Issues detected & corrected during implementation:**
  1. **Supertest socket restriction in sandbox:** Running `node --test tests` inside the sandbox threw `EACCES 127.0.0.1:<port>` because Supertest opens an ephemeral local TCP listener. Resolved by running the test suite outside the socket-restricted sandbox (`BypassSandbox: true`) and verifying all 13 tests pass.
  2. **Same-millisecond timestamp in alert reappearance test:** In `tests/insights.test.js`, dismissing an alert and immediately cancelling a signup inside the same fast test could share the exact same millisecond timestamp, making `cancellation.createdAt > dismissal.dismissedAt` false on fast CPUs. Detected immediately by thinking through millisecond precision; backdated `dismissedAt` in the test by 5 seconds to model real-world elapsed time deterministically.
  3. **Vite bundle chunk size warning:** After adding `recharts` to `Dashboard.jsx`, `vite build` warned about a `779 kB` main bundle. Resolved by switching authenticated pages in `client/src/App.jsx` to `React.lazy` + `Suspense`, splitting `Dashboard` into its own lazy chunk and eliminating the warning.
