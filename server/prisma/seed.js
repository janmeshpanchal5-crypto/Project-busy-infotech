import 'dotenv/config'
import bcrypt from 'bcryptjs'
import prisma from '../prisma.js'

function buildUtcDateAndRange(offsetDays, startTime, durationMinutes) {
  const now = new Date()
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays, 0, 0, 0, 0))
  const [hours, minutes] = startTime.split(':').map(Number)
  const startAt = new Date(base.getTime() + (hours * 60 + minutes) * 60 * 1000)
  const endAt = new Date(startAt.getTime() + durationMinutes * 60 * 1000)
  return { date: base, startAt, endAt }
}

async function main() {
  console.log('Seeding Volunteer Scheduling database...')

  const coordinatorPassword = await bcrypt.hash('Coordinator123!', 10)
  const volunteerPassword = await bcrypt.hash('Volunteer123!', 10)

  const coordinator = await prisma.user.upsert({
    where: { email: 'coordinator@volunteerhub.org' },
    update: {},
    create: {
      name: 'Alex Rivera (Coordinator)',
      email: 'coordinator@volunteerhub.org',
      passwordHash: coordinatorPassword,
      role: 'COORDINATOR',
    },
  })

  const volunteer1 = await prisma.user.upsert({
    where: { email: 'volunteer@volunteerhub.org' },
    update: {},
    create: {
      name: 'Jordan Patel',
      email: 'volunteer@volunteerhub.org',
      passwordHash: volunteerPassword,
      role: 'VOLUNTEER',
    },
  })

  const volunteer2 = await prisma.user.upsert({
    where: { email: 'maya@volunteerhub.org' },
    update: {},
    create: {
      name: 'Maya Chen',
      email: 'maya@volunteerhub.org',
      passwordHash: volunteerPassword,
      role: 'VOLUNTEER',
    },
  })

  const volunteer3 = await prisma.user.upsert({
    where: { email: 'liam@volunteerhub.org' },
    update: {},
    create: {
      name: 'Liam O\'Connor',
      email: 'liam@volunteerhub.org',
      passwordHash: volunteerPassword,
      role: 'VOLUNTEER',
    },
  })

  const existingPrograms = await prisma.program.count()
  if (existingPrograms > 0) {
    console.log('Programs already exist; preserving existing schedule data.')
    return
  }

  const foodBank = await prisma.program.create({
    data: {
      name: 'Community Food Bank',
      description: 'Sorting, packing, and distributing fresh groceries to neighborhood families.',
    },
  })

  const seniorOutreach = await prisma.program.create({
    data: {
      name: 'Senior Outreach & Meals',
      description: 'Friendly check-in visits and warm meal delivery for homebound seniors.',
    },
  })

  const literacy = await prisma.program.create({
    data: {
      name: 'Youth Literacy Tutoring',
      description: 'After-school reading support for elementary students.',
    },
  })

  await prisma.program.create({
    data: {
      name: 'Winter Coat Drive 2025',
      description: 'Seasonal collection campaign (completed and archived).',
      isArchived: true,
      archivedAt: new Date(),
    },
  })

  await prisma.programMembership.createMany({
    data: [
      { userId: volunteer1.id, programId: foodBank.id },
      { userId: volunteer1.id, programId: seniorOutreach.id },
      { userId: volunteer2.id, programId: foodBank.id },
      { userId: volunteer2.id, programId: literacy.id },
      { userId: volunteer3.id, programId: seniorOutreach.id },
      { userId: volunteer3.id, programId: literacy.id },
    ],
    skipDuplicates: true,
  })

  const shiftDefs = [
    // Upcoming within next 3 days (triggers understaffed alerts if unfilled/partially filled)
    {
      programId: foodBank.id,
      offsetDays: 1,
      startTime: '09:00',
      durationMinutes: 180,
      location: 'Downtown Warehouse - Bay A',
      requiredHeadcount: 4,
      signups: [volunteer1.id],
      fillState: 'PARTIALLY_FILLED',
    },
    {
      programId: seniorOutreach.id,
      offsetDays: 2,
      startTime: '13:00',
      durationMinutes: 120,
      location: 'Eastside Senior Center',
      requiredHeadcount: 3,
      signups: [],
      fillState: 'OPEN',
    },
    {
      programId: literacy.id,
      offsetDays: 2,
      startTime: '15:30',
      durationMinutes: 90,
      location: 'Public Library - Room 204',
      requiredHeadcount: 2,
      signups: [volunteer2.id, volunteer3.id],
      fillState: 'FILLED',
    },
    // Later this week & past weeks for dashboard analytics
    {
      programId: foodBank.id,
      offsetDays: 5,
      startTime: '10:00',
      durationMinutes: 180,
      location: 'Downtown Warehouse - Bay B',
      requiredHeadcount: 5,
      signups: [volunteer1.id, volunteer2.id],
      fillState: 'PARTIALLY_FILLED',
    },
    {
      programId: seniorOutreach.id,
      offsetDays: -3,
      startTime: '10:00',
      durationMinutes: 120,
      location: 'Oakridge Community Hall',
      requiredHeadcount: 2,
      signups: [volunteer1.id, volunteer3.id],
      fillState: 'CLOSED',
      closedAt: new Date(),
    },
    {
      programId: foodBank.id,
      offsetDays: -14,
      startTime: '09:00',
      durationMinutes: 150,
      location: 'Downtown Warehouse - Bay A',
      requiredHeadcount: 2,
      signups: [volunteer1.id, volunteer2.id],
      fillState: 'FILLED',
    },
    {
      programId: literacy.id,
      offsetDays: -28,
      startTime: '16:00',
      durationMinutes: 90,
      location: 'Public Library - Room 204',
      requiredHeadcount: 2,
      signups: [volunteer2.id],
      fillState: 'PARTIALLY_FILLED',
    },
  ]

  for (const def of shiftDefs) {
    const { date, startAt, endAt } = buildUtcDateAndRange(def.offsetDays, def.startTime, def.durationMinutes)
    const shift = await prisma.shift.create({
      data: {
        programId: def.programId,
        date,
        startTime: def.startTime,
        durationMinutes: def.durationMinutes,
        startAt,
        endAt,
        location: def.location,
        requiredHeadcount: def.requiredHeadcount,
        fillState: def.fillState,
        closedAt: def.closedAt || null,
      },
    })

    await prisma.shiftEvent.create({
      data: {
        shiftId: shift.id,
        actorId: coordinator.id,
        eventType: 'CREATED',
        newState: 'OPEN',
        note: 'Initial shift created during database seed.',
      },
    })

    for (const userId of def.signups) {
      const signupCreatedAt = def.offsetDays < 0 ? startAt : new Date()
      await prisma.signup.create({
        data: {
          shiftId: shift.id,
          userId,
          createdAt: signupCreatedAt,
        },
      })
      await prisma.shiftEvent.create({
        data: {
          shiftId: shift.id,
          actorId: userId,
          eventType: 'SIGNUP_ADDED',
          note: 'Volunteer signed up for shift.',
        },
      })
    }

    if (def.fillState === 'CLOSED') {
      await prisma.shiftEvent.create({
        data: {
          shiftId: shift.id,
          actorId: coordinator.id,
          eventType: 'CLOSED',
          oldState: 'FILLED',
          newState: 'CLOSED',
          note: 'Shift closed after completion.',
        },
      })
    } else if (def.fillState !== 'OPEN') {
      await prisma.shiftEvent.create({
        data: {
          shiftId: shift.id,
          actorId: coordinator.id,
          eventType: 'STATUS_CHANGED',
          oldState: 'OPEN',
          newState: def.fillState,
          note: 'Fill state updated based on volunteer signups.',
        },
      })
    }
  }

  console.log('Seed completed successfully.')
}

main()
  .catch((err) => {
    console.error('Seed failed:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
