-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('COORDINATOR', 'VOLUNTEER');

-- CreateEnum
CREATE TYPE "ShiftFillState" AS ENUM ('OPEN', 'PARTIALLY_FILLED', 'FILLED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ShiftEventType" AS ENUM ('CREATED', 'RECURRING_CREATED', 'UPDATED', 'STATUS_CHANGED', 'SIGNUP_ADDED', 'SIGNUP_CANCELLED', 'COORDINATOR_NOTE', 'CLOSED', 'REOPENED', 'DELETED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'VOLUNTEER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Program" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Program_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgramMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgramMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "location" TEXT NOT NULL,
    "requiredHeadcount" INTEGER NOT NULL,
    "fillState" "ShiftFillState" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Shift_durationMinutes_positive" CHECK ("durationMinutes" > 0),
    CONSTRAINT "Shift_requiredHeadcount_positive" CHECK ("requiredHeadcount" > 0),
    CONSTRAINT "Shift_endAt_after_startAt" CHECK ("endAt" > "startAt")
);

-- CreateTable
CREATE TABLE "Signup" (
    "id" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Signup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftEvent" (
    "id" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "actorId" TEXT,
    "eventType" "ShiftEventType" NOT NULL,
    "oldState" TEXT,
    "newState" TEXT,
    "note" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertDismissal" (
    "id" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dismissedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlertDismissal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Program_isArchived_name_idx" ON "Program"("isArchived", "name");

-- CreateIndex
CREATE INDEX "ProgramMembership_programId_idx" ON "ProgramMembership"("programId");

-- CreateIndex
CREATE INDEX "ProgramMembership_userId_idx" ON "ProgramMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ProgramMembership_userId_programId_key" ON "ProgramMembership"("userId", "programId");

-- CreateIndex
CREATE INDEX "Shift_programId_date_idx" ON "Shift"("programId", "date");

-- CreateIndex
CREATE INDEX "Shift_deletedAt_fillState_startAt_idx" ON "Shift"("deletedAt", "fillState", "startAt");

-- CreateIndex
CREATE INDEX "Shift_deletedAt_startAt_idx" ON "Shift"("deletedAt", "startAt");

-- CreateIndex
CREATE INDEX "Shift_programId_deletedAt_date_startTime_idx" ON "Shift"("programId", "deletedAt", "date", "startTime");

-- CreateIndex
CREATE INDEX "Signup_userId_idx" ON "Signup"("userId");

-- CreateIndex
CREATE INDEX "Signup_createdAt_idx" ON "Signup"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Signup_shiftId_userId_key" ON "Signup"("shiftId", "userId");

-- CreateIndex
CREATE INDEX "ShiftEvent_shiftId_createdAt_idx" ON "ShiftEvent"("shiftId", "createdAt");

-- CreateIndex
CREATE INDEX "ShiftEvent_eventType_createdAt_idx" ON "ShiftEvent"("eventType", "createdAt");

-- CreateIndex
CREATE INDEX "AlertDismissal_userId_dismissedAt_idx" ON "AlertDismissal"("userId", "dismissedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AlertDismissal_shiftId_userId_key" ON "AlertDismissal"("shiftId", "userId");

-- AddForeignKey
ALTER TABLE "ProgramMembership" ADD CONSTRAINT "ProgramMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgramMembership" ADD CONSTRAINT "ProgramMembership_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Signup" ADD CONSTRAINT "Signup_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Signup" ADD CONSTRAINT "Signup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftEvent" ADD CONSTRAINT "ShiftEvent_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftEvent" ADD CONSTRAINT "ShiftEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertDismissal" ADD CONSTRAINT "AlertDismissal_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertDismissal" ADD CONSTRAINT "AlertDismissal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Database-level immutability guard for ShiftEvent
CREATE OR REPLACE FUNCTION prevent_shift_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ShiftEvent rows are immutable and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER shift_event_immutable_guard
BEFORE UPDATE OR DELETE ON "ShiftEvent"
FOR EACH ROW
EXECUTE FUNCTION prevent_shift_event_mutation();
