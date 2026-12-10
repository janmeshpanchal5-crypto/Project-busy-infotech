import crypto from 'node:crypto'

function nextId(prefix = 'id') {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
}

function clone(val) {
  return val === undefined ? undefined : JSON.parse(JSON.stringify(val))
}

function matchesWhere(row, where = {}) {
  if (!where) return true
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'AND') {
      if (!cond.every((c) => matchesWhere(row, c))) return false
      continue
    }
    if (key === 'OR') {
      if (!cond.some((c) => matchesWhere(row, c))) return false
      continue
    }
    if (key === 'NOT') {
      if (matchesWhere(row, cond)) return false
      continue
    }
    const value = row[key]
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
      if ('equals' in cond && value !== cond.equals) return false
      if ('not' in cond && value === cond.not) return false
      if ('in' in cond && !cond.in.includes(value)) return false
      if ('notIn' in cond && cond.notIn.includes(value)) return false
      if ('lt' in cond && !(new Date(value) < new Date(cond.lt))) return false
      if ('lte' in cond && !(new Date(value) <= new Date(cond.lte))) return false
      if ('gt' in cond && !(new Date(value) > new Date(cond.gt))) return false
      if ('gte' in cond && !(new Date(value) >= new Date(cond.gte))) return false
      if ('contains' in cond) {
        const hay = String(value || '')
        const needle = String(cond.contains || '')
        const ok = cond.mode === 'insensitive'
          ? hay.toLowerCase().includes(needle.toLowerCase())
          : hay.includes(needle)
        if (!ok) return false
      }
      continue
    }
    if (cond === null) {
      if (value !== null && value !== undefined) return false
    } else if (value instanceof Date || cond instanceof Date) {
      if (new Date(value).getTime() !== new Date(cond).getTime()) return false
    } else if (value !== cond) {
      return false
    }
  }
  return true
}

function applySelect(row, select) {
  if (!select) return clone(row)
  const out = {}
  for (const [k, v] of Object.entries(select)) {
    if (v === true) out[k] = clone(row[k])
  }
  return out
}

export function createMockDb() {
  const store = {
    users: [],
    programs: [],
    programMemberships: [],
    shifts: [],
    signups: [],
    shiftEvents: [],
    alertDismissals: [],
  }

  function hydrateUser(user, { select, include } = {}) {
    if (!user) return null
    const base = select ? applySelect(user, select) : clone(user)
    const spec = select || include || {}
    if (spec.memberships) {
      const mList = store.programMemberships
        .filter((m) => m.userId === user.id)
        .map((m) => {
          const prog = store.programs.find((p) => p.id === m.programId)
          return {
            ...clone(m),
            program: prog ? clone(prog) : null,
          }
        })
      base.memberships = mList
    }
    if (spec._count?.select) {
      base._count = {}
      if (spec._count.select.signups) {
        base._count.signups = store.signups.filter((s) => s.userId === user.id).length
      }
    }
    return base
  }

  function hydrateProgram(program, { include, select } = {}) {
    if (!program) return null
    const base = select ? applySelect(program, select) : clone(program)
    const spec = select || include || {}
    if (spec.members) {
      base.members = store.programMemberships
        .filter((m) => m.programId === program.id)
        .map((m) => {
          const u = store.users.find((usr) => usr.id === m.userId)
          return {
            ...clone(m),
            user: u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null,
          }
        })
    }
    if (spec._count?.select) {
      base._count = {}
      if (spec._count.select.members) {
        base._count.members = store.programMemberships.filter((m) => m.programId === program.id).length
      }
      if (spec._count.select.shifts) {
        const shiftWhere = typeof spec._count.select.shifts === 'object' ? spec._count.select.shifts.where : null
        base._count.shifts = store.shifts.filter(
          (s) => s.programId === program.id && (!shiftWhere || matchesWhere(s, shiftWhere))
        ).length
      }
    }
    return base
  }

  function hydrateShift(shift, { include } = {}) {
    if (!shift) return null
    const base = clone(shift)
    base.date = new Date(shift.date)
    base.startAt = new Date(shift.startAt)
    base.endAt = new Date(shift.endAt)
    if (!include) return base
    if (include.program) {
      const prog = store.programs.find((p) => p.id === shift.programId)
      base.program = prog ? clone(prog) : null
    }
    if (include.signups) {
      base.signups = store.signups
        .filter((s) => s.shiftId === shift.id)
        .map((s) => {
          const u = store.users.find((usr) => usr.id === s.userId)
          return {
            ...clone(s),
            createdAt: new Date(s.createdAt),
            user: u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null,
          }
        })
    }
    if (include.events) {
      base.events = store.shiftEvents
        .filter((e) => e.shiftId === shift.id)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((e) => {
          const actor = e.actorId ? store.users.find((u) => u.id === e.actorId) : null
          return {
            ...clone(e),
            createdAt: new Date(e.createdAt),
            actor: actor ? { id: actor.id, name: actor.name, email: actor.email, role: actor.role } : null,
          }
        })
    }
    if (include.alertDismissals) {
      base.alertDismissals = store.alertDismissals
        .filter((d) => d.shiftId === shift.id)
        .map((d) => ({ ...clone(d), dismissedAt: new Date(d.dismissedAt) }))
    }
    if (include._count?.select?.signups) {
      base._count = {
        signups: store.signups.filter((s) => s.shiftId === shift.id).length,
      }
    }
    return base
  }

  const db = {
    _store: store,
    $transaction: async (fn) => fn(db),
    $queryRaw: async () => [],

    user: {
      findUnique: async ({ where, select, include }) => {
        const found = store.users.find((u) =>
          (where.id && u.id === where.id) || (where.email && u.email === where.email)
        )
        return hydrateUser(found, { select, include })
      },
      findMany: async ({ where, select, include } = {}) => {
        return store.users
          .filter((u) => matchesWhere(u, where))
          .map((u) => hydrateUser(u, { select, include }))
      },
      create: async ({ data, select }) => {
        if (store.users.some((u) => u.email === data.email)) {
          const err = new Error('Unique constraint failed')
          err.code = 'P2002'
          throw err
        }
        const now = new Date()
        const row = {
          id: data.id || nextId('usr'),
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role || 'VOLUNTEER',
          createdAt: now,
          updatedAt: now,
        }
        store.users.push(row)
        return hydrateUser(row, { select })
      },
      update: async ({ where, data, select }) => {
        const row = store.users.find((u) => u.id === where.id)
        if (!row) {
          const err = new Error('Not found')
          err.code = 'P2025'
          throw err
        }
        Object.assign(row, data, { updatedAt: new Date() })
        return hydrateUser(row, { select })
      },
    },

    program: {
      findUnique: async ({ where, include, select }) => {
        const found = store.programs.find((p) => p.id === where.id)
        return hydrateProgram(found, { include, select })
      },
      findMany: async ({ where, include, select } = {}) => {
        return store.programs
          .filter((p) => matchesWhere(p, where))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => hydrateProgram(p, { include, select }))
      },
      create: async ({ data, include }) => {
        const now = new Date()
        const row = {
          id: data.id || nextId('prg'),
          name: data.name,
          description: data.description ?? null,
          isArchived: Boolean(data.isArchived),
          archivedAt: data.archivedAt ?? null,
          createdAt: now,
          updatedAt: now,
        }
        store.programs.push(row)
        return hydrateProgram(row, { include })
      },
      update: async ({ where, data, include }) => {
        const row = store.programs.find((p) => p.id === where.id)
        if (!row) {
          const err = new Error('Not found')
          err.code = 'P2025'
          throw err
        }
        Object.assign(row, data, { updatedAt: new Date() })
        return hydrateProgram(row, { include })
      },
    },

    programMembership: {
      findUnique: async ({ where }) => {
        if (where.userId_programId) {
          const { userId, programId } = where.userId_programId
          return clone(store.programMemberships.find((m) => m.userId === userId && m.programId === programId)) || null
        }
        return clone(store.programMemberships.find((m) => m.id === where.id)) || null
      },
      findMany: async ({ where, include } = {}) => {
        return store.programMemberships
          .filter((m) => matchesWhere(m, where))
          .map((m) => {
            const out = clone(m)
            if (include?.user) {
              const u = store.users.find((usr) => usr.id === m.userId)
              out.user = u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null
            }
            if (include?.program) {
              const p = store.programs.find((prg) => prg.id === m.programId)
              out.program = p ? clone(p) : null
            }
            return out
          })
      },
      create: async ({ data, include }) => {
        if (store.programMemberships.some((m) => m.userId === data.userId && m.programId === data.programId)) {
          const err = new Error('Unique constraint failed')
          err.code = 'P2002'
          throw err
        }
        const row = {
          id: nextId('mem'),
          userId: data.userId,
          programId: data.programId,
          createdAt: new Date(),
        }
        store.programMemberships.push(row)
        const out = clone(row)
        if (include?.user) {
          const u = store.users.find((usr) => usr.id === row.userId)
          out.user = u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null
        }
        if (include?.program) {
          const p = store.programs.find((prg) => prg.id === row.programId)
          out.program = p ? clone(p) : null
        }
        return out
      },
      delete: async ({ where }) => {
        let idx = -1
        if (where.userId_programId) {
          const { userId, programId } = where.userId_programId
          idx = store.programMemberships.findIndex((m) => m.userId === userId && m.programId === programId)
        } else {
          idx = store.programMemberships.findIndex((m) => m.id === where.id)
        }
        if (idx === -1) {
          const err = new Error('Not found')
          err.code = 'P2025'
          throw err
        }
        const [removed] = store.programMemberships.splice(idx, 1)
        return clone(removed)
      },
    },

    shift: {
      findUnique: async ({ where, include }) => {
        const found = store.shifts.find((s) => s.id === where.id)
        return hydrateShift(found, { include })
      },
      findFirst: async ({ where, include } = {}) => {
        const found = store.shifts.find((s) => matchesWhere(s, where))
        return hydrateShift(found, { include })
      },
      findMany: async ({ where, include, orderBy, skip, take } = {}) => {
        let rows = store.shifts.filter((s) => {
          if (where?.program && s.programId) {
            const prog = store.programs.find((p) => p.id === s.programId)
            if (!matchesWhere(prog, where.program)) return false
          }
          const copyWhere = { ...where }
          delete copyWhere.program
          // Support OR across program.name / location
          if (copyWhere.OR) {
            const orOk = copyWhere.OR.some((branch) => {
              if (branch.program) {
                const prog = store.programs.find((p) => p.id === s.programId)
                return matchesWhere(prog, branch.program)
              }
              return matchesWhere(s, branch)
            })
            if (!orOk) return false
            delete copyWhere.OR
          }
          return matchesWhere(s, copyWhere)
        })

        if (orderBy) {
          const specs = Array.isArray(orderBy) ? orderBy : [orderBy]
          rows.sort((a, b) => {
            for (const spec of specs) {
              const [[field, dir]] = Object.entries(spec)
              const mult = dir === 'desc' ? -1 : 1
              const va = a[field]
              const vb = b[field]
              if (va instanceof Date || vb instanceof Date || field === 'startAt' || field === 'date' || field === 'createdAt') {
                const diff = new Date(va).getTime() - new Date(vb).getTime()
                if (diff !== 0) return diff * mult
              } else if (typeof va === 'number' && typeof vb === 'number') {
                if (va !== vb) return (va - vb) * mult
              } else {
                const cmp = String(va).localeCompare(String(vb))
                if (cmp !== 0) return cmp * mult
              }
            }
            return 0
          })
        }

        if (typeof skip === 'number') rows = rows.slice(skip)
        if (typeof take === 'number') rows = rows.slice(0, take)
        return rows.map((s) => hydrateShift(s, { include }))
      },
      count: async ({ where } = {}) => {
        const list = await db.shift.findMany({ where })
        return list.length
      },
      create: async ({ data, include }) => {
        const now = new Date()
        const row = {
          id: data.id || nextId('shf'),
          programId: data.programId,
          date: new Date(data.date),
          startTime: data.startTime,
          durationMinutes: data.durationMinutes,
          startAt: new Date(data.startAt),
          endAt: new Date(data.endAt),
          location: data.location,
          requiredHeadcount: data.requiredHeadcount,
          fillState: data.fillState || 'OPEN',
          closedAt: data.closedAt || null,
          deletedAt: data.deletedAt || null,
          createdAt: now,
          updatedAt: now,
        }
        store.shifts.push(row)
        return hydrateShift(row, { include })
      },
      update: async ({ where, data, include }) => {
        const row = store.shifts.find((s) => s.id === where.id)
        if (!row) {
          const err = new Error('Not found')
          err.code = 'P2025'
          throw err
        }
        Object.assign(row, data, { updatedAt: new Date() })
        return hydrateShift(row, { include })
      },
    },

    signup: {
      findUnique: async ({ where }) => {
        if (where.shiftId_userId) {
          const { shiftId, userId } = where.shiftId_userId
          return clone(store.signups.find((s) => s.shiftId === shiftId && s.userId === userId)) || null
        }
        return clone(store.signups.find((s) => s.id === where.id)) || null
      },
      findMany: async ({ where, include } = {}) => {
        return store.signups
          .filter((s) => {
            if (where?.shift) {
              const shf = store.shifts.find((x) => x.id === s.shiftId)
              if (!shf || !matchesWhere(shf, where.shift)) return false
            }
            const copyWhere = { ...where }
            delete copyWhere.shift
            return matchesWhere(s, copyWhere)
          })
          .map((s) => {
            const out = clone(s)
            out.createdAt = new Date(s.createdAt)
            if (include?.shift) {
              const shf = store.shifts.find((x) => x.id === s.shiftId)
              out.shift = hydrateShift(shf, { include: include.shift.include })
            }
            if (include?.user) {
              const u = store.users.find((usr) => usr.id === s.userId)
              out.user = u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null
            }
            return out
          })
      },
      count: async ({ where } = {}) => {
        return store.signups.filter((s) => matchesWhere(s, where)).length
      },
      create: async ({ data }) => {
        if (store.signups.some((s) => s.shiftId === data.shiftId && s.userId === data.userId)) {
          const err = new Error('Unique constraint failed')
          err.code = 'P2002'
          throw err
        }
        const row = {
          id: nextId('sig'),
          shiftId: data.shiftId,
          userId: data.userId,
          createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
        }
        store.signups.push(row)
        return clone(row)
      },
      delete: async ({ where }) => {
        let idx = -1
        if (where.shiftId_userId) {
          const { shiftId, userId } = where.shiftId_userId
          idx = store.signups.findIndex((s) => s.shiftId === shiftId && s.userId === userId)
        } else {
          idx = store.signups.findIndex((s) => s.id === where.id)
        }
        if (idx === -1) {
          const err = new Error('Not found')
          err.code = 'P2025'
          throw err
        }
        const [removed] = store.signups.splice(idx, 1)
        return clone(removed)
      },
    },

    shiftEvent: {
      findMany: async ({ where, include, orderBy, skip, take } = {}) => {
        let rows = store.shiftEvents.filter((e) => {
          if (where?.shift) {
            const shf = store.shifts.find((s) => s.id === e.shiftId)
            if (!shf || !matchesWhere(shf, where.shift)) return false
          }
          const copyWhere = { ...where }
          delete copyWhere.shift
          return matchesWhere(e, copyWhere)
        })
        if (orderBy) {
          const specs = Array.isArray(orderBy) ? orderBy : [orderBy]
          rows.sort((a, b) => {
            for (const spec of specs) {
              const [[field, dir]] = Object.entries(spec)
              const mult = dir === 'desc' ? -1 : 1
              const diff = new Date(a[field]).getTime() - new Date(b[field]).getTime()
              if (diff !== 0) return diff * mult
            }
            return 0
          })
        }
        if (typeof skip === 'number') rows = rows.slice(skip)
        if (typeof take === 'number') rows = rows.slice(0, take)
        return rows.map((e) => {
          const out = clone(e)
          out.createdAt = new Date(e.createdAt)
          if (include?.actor) {
            const u = e.actorId ? store.users.find((usr) => usr.id === e.actorId) : null
            out.actor = u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null
          }
          if (include?.shift) {
            const s = store.shifts.find((shf) => shf.id === e.shiftId)
            out.shift = hydrateShift(s, { include: include.shift.include })
          }
          return out
        })
      },
      count: async ({ where } = {}) => {
        const list = await db.shiftEvent.findMany({ where })
        return list.length
      },
      create: async ({ data, include }) => {
        const row = {
          id: nextId('evt'),
          shiftId: data.shiftId,
          actorId: data.actorId ?? null,
          eventType: data.eventType,
          oldState: data.oldState ?? null,
          newState: data.newState ?? null,
          note: data.note ?? null,
          metadata: data.metadata ?? null,
          createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
        }
        store.shiftEvents.push(row)
        const out = clone(row)
        out.createdAt = new Date(row.createdAt)
        if (include?.actor) {
          const u = row.actorId ? store.users.find((usr) => usr.id === row.actorId) : null
          out.actor = u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null
        }
        return out
      },
    },

    alertDismissal: {
      findMany: async ({ where } = {}) => {
        return store.alertDismissals
          .filter((d) => matchesWhere(d, where))
          .map((d) => ({ ...clone(d), dismissedAt: new Date(d.dismissedAt) }))
      },
      upsert: async ({ where, update, create }) => {
        const { shiftId, userId } = where.shiftId_userId
        const existing = store.alertDismissals.find((d) => d.shiftId === shiftId && d.userId === userId)
        if (existing) {
          Object.assign(existing, update)
          return { ...clone(existing), dismissedAt: new Date(existing.dismissedAt) }
        }
        const row = {
          id: nextId('alrt'),
          shiftId: create.shiftId,
          userId: create.userId,
          dismissedAt: create.dismissedAt ? new Date(create.dismissedAt) : new Date(),
        }
        store.alertDismissals.push(row)
        return { ...clone(row), dismissedAt: new Date(row.dismissedAt) }
      },
    },
  }

  return db
}
