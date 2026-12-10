import { useEffect, useState, useCallback } from 'react'
import {
  Plus,
  Repeat,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Pencil,
  Trash2,
  Eye,
  X,
  UserCheck,
  UserMinus,
} from 'lucide-react'
import { apiDownload, apiRequest } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'

const FILL_BADGE_STYLES = {
  OPEN: 'bg-emerald-100 text-emerald-700',
  PARTIALLY_FILLED: 'bg-amber-100 text-amber-800',
  FILLED: 'bg-indigo-100 text-indigo-700',
  CLOSED: 'bg-slate-200 text-slate-700',
}

const INITIAL_FORM = {
  programId: '',
  date: '',
  startTime: '09:00',
  durationMinutes: 120,
  location: '',
  requiredHeadcount: 3,
}

const INITIAL_RECURRING = {
  programId: '',
  startDate: '',
  weeks: 4,
  startTime: '09:00',
  durationMinutes: 120,
  location: '',
  requiredHeadcount: 3,
  excludedDatesText: '',
}

export default function Shifts() {
  const { isCoordinator } = useAuth()

  const [shifts, setShifts] = useState([])
  const [programs, setPrograms] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  // Filters & Pagination
  const [q, setQ] = useState('')
  const [programId, setProgramId] = useState('')
  const [fillState, setFillState] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [mine, setMine] = useState(false)
  const [sortBy, setSortBy] = useState('startAt')
  const [sortDir, setSortDir] = useState('asc')
  const [page, setPage] = useState(1)
  const [limit] = useState(10)

  // Shift CRUD modal
  const [showShiftModal, setShowShiftModal] = useState(false)
  const [editingShift, setEditingShift] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)

  // Recurring modal
  const [showRecurringModal, setShowRecurringModal] = useState(false)
  const [recForm, setRecForm] = useState(INITIAL_RECURRING)
  const [recReport, setRecReport] = useState(null)

  // Detail modal
  const [detailShift, setDetailShift] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [addingNote, setAddingNote] = useState(false)

  const buildQueryString = useCallback(
    (includePaging = true) => {
      const params = new URLSearchParams()
      if (q.trim()) params.set('q', q.trim())
      if (programId) params.set('programId', programId)
      if (fillState) params.set('fillState', fillState)
      if (dateFrom) params.set('dateFrom', dateFrom)
      if (dateTo) params.set('dateTo', dateTo)
      if (mine) params.set('mine', 'true')
      params.set('sortBy', sortBy)
      params.set('sortDir', sortDir)
      if (includePaging) {
        params.set('page', String(page))
        params.set('limit', String(limit))
      }
      return params.toString()
    },
    [q, programId, fillState, dateFrom, dateTo, mine, sortBy, sortDir, page, limit]
  )

  const loadShifts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiRequest(`/api/shifts?${buildQueryString(true)}`)
      setShifts(data.items)
      setTotal(data.total)
      setTotalPages(data.totalPages)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [buildQueryString])

  useEffect(() => {
    apiRequest('/api/programs?includeArchived=false')
      .then((d) => setPrograms(d.programs))
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadShifts()
  }, [loadShifts])

  function openCreateShift() {
    setEditingShift(null)
    setForm({
      ...INITIAL_FORM,
      programId: programs[0]?.id || '',
      date: new Date().toISOString().slice(0, 10),
    })
    setShowShiftModal(true)
    setError('')
  }

  function openEditShift(shift) {
    setEditingShift(shift)
    setForm({
      programId: shift.programId,
      date: shift.date,
      startTime: shift.startTime,
      durationMinutes: shift.durationMinutes,
      location: shift.location,
      requiredHeadcount: shift.requiredHeadcount,
    })
    setShowShiftModal(true)
    setError('')
  }

  async function handleSaveShift(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      const payload = {
        ...form,
        durationMinutes: Number(form.durationMinutes),
        requiredHeadcount: Number(form.requiredHeadcount),
      }
      if (editingShift) {
        await apiRequest(`/api/shifts/${editingShift.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        setFeedback('Shift updated.')
      } else {
        await apiRequest('/api/shifts', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        setFeedback('Shift created.')
      }
      setShowShiftModal(false)
      await loadShifts()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleRecurringSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setRecReport(null)
    try {
      const excludedDates = recForm.excludedDatesText
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean)

      const report = await apiRequest('/api/shifts/recurring', {
        method: 'POST',
        body: JSON.stringify({
          programId: recForm.programId,
          startDate: recForm.startDate,
          weeks: Number(recForm.weeks),
          startTime: recForm.startTime,
          durationMinutes: Number(recForm.durationMinutes),
          location: recForm.location,
          requiredHeadcount: Number(recForm.requiredHeadcount),
          excludedDates,
        }),
      })
      setRecReport(report)
      setFeedback(
        `Recurring schedule generated: ${report.createdCount} created, ${report.skippedHolidayCount} holiday exclusions, ${report.duplicateCount} duplicates skipped.`
      )
      await loadShifts()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleSignup(shiftId) {
    setError('')
    setFeedback('')
    try {
      await apiRequest(`/api/shifts/${shiftId}/signup`, { method: 'POST' })
      setFeedback('You are signed up for this shift.')
      await loadShifts()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCancelSignup(shiftId, targetUserId = null) {
    setError('')
    setFeedback('')
    try {
      const path = targetUserId
        ? `/api/shifts/${shiftId}/signup/${targetUserId}`
        : `/api/shifts/${shiftId}/signup`
      await apiRequest(path, { method: 'DELETE' })
      setFeedback('Signup cancelled.')
      await loadShifts()
      if (detailShift && detailShift.id === shiftId) {
        await openDetail(shiftId)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleToggleClose(shift) {
    setError('')
    setFeedback('')
    try {
      const action = shift.fillState === 'CLOSED' ? 'reopen' : 'close'
      await apiRequest(`/api/shifts/${shift.id}/${action}`, { method: 'POST' })
      setFeedback(`Shift ${action === 'close' ? 'closed' : 'reopened'}.`)
      await loadShifts()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDeleteShift(shiftId) {
    setError('')
    setFeedback('')
    try {
      await apiRequest(`/api/shifts/${shiftId}`, { method: 'DELETE' })
      setFeedback('Shift removed.')
      await loadShifts()
    } catch (err) {
      setError(err.message)
    }
  }

  async function openDetail(shiftId) {
    setDetailLoading(true)
    try {
      const data = await apiRequest(`/api/shifts/${shiftId}`)
      setDetailShift(data.shift)
    } catch (err) {
      setError(err.message)
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleAddCoordinatorNote(e) {
    e.preventDefault()
    if (!detailShift || !noteText.trim()) return
    setAddingNote(true)
    setError('')
    try {
      await apiRequest(`/api/shifts/${detailShift.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteText.trim() }),
      })
      setNoteText('')
      await openDetail(detailShift.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setAddingNote(false)
    }
  }

  async function handleExportCsv() {
    setError('')
    try {
      await apiDownload(`/api/shifts/export/roster.csv?${buildQueryString(false)}`, 'volunteer-roster.csv')
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Shifts</h2>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, manage recurring schedules, and sign up for upcoming shifts.
          </p>
        </div>

        {isCoordinator && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download size={16} /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setRecForm({
                  ...INITIAL_RECURRING,
                  programId: programs[0]?.id || '',
                  startDate: new Date().toISOString().slice(0, 10),
                })
                setRecReport(null)
                setShowRecurringModal(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
            >
              <Repeat size={16} /> Recurring
            </button>
            <button
              type="button"
              onClick={openCreateShift}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus size={16} /> New Shift
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="mt-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            placeholder="Search program or location..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <select
          value={programId}
          onChange={(e) => {
            setProgramId(e.target.value)
            setPage(1)
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All programs</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={fillState}
          onChange={(e) => {
            setFillState(e.target.value)
            setPage(1)
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All fill states</option>
          <option value="OPEN">Open</option>
          <option value="PARTIALLY_FILLED">Partially Filled</option>
          <option value="FILLED">Filled</option>
          <option value="CLOSED">Closed</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value)
            setPage(1)
          }}
          aria-label="From date"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value)
            setPage(1)
          }}
          aria-label="To date"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={mine}
                onChange={(e) => {
                  setMine(e.target.checked)
                  setPage(1)
                }}
                className="rounded border-slate-300 text-indigo-600"
              />
              My signups only
            </label>

            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-500">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
              >
                <option value="startAt">Date & Time</option>
                <option value="fillState">Fill State</option>
                <option value="requiredHeadcount">Headcount</option>
                <option value="location">Location</option>
              </select>
              <select
                value={sortDir}
                onChange={(e) => setSortDir(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
              >
                <option value="asc">Asc</option>
                <option value="desc">Desc</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setQ('')
              setProgramId('')
              setFillState('')
              setDateFrom('')
              setDateTo('')
              setMine(false)
              setSortBy('startAt')
              setSortDir('asc')
              setPage(1)
            }}
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            Reset filters
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {feedback}
        </div>
      )}

      {/* Shifts Table */}
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Date & Time</th>
              <th className="px-4 py-3">Program</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3">Staffing</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  Loading shifts...
                </td>
              </tr>
            ) : shifts.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  No shifts match your current filters.
                </td>
              </tr>
            ) : (
              shifts.map((shift) => (
                <tr key={shift.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{shift.date}</p>
                    <p className="text-xs text-slate-500">
                      {shift.startTime} · {(shift.durationMinutes / 60).toFixed(1)} hrs ({shift.durationMinutes}m)
                    </p>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{shift.program?.name}</td>
                  <td className="px-4 py-3 text-slate-600">{shift.location}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900">
                      {shift.signupCount} / {shift.requiredHeadcount}
                    </span>
                    <span className="ml-1.5 text-xs text-slate-500">
                      ({shift.spotsRemaining} left)
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        FILL_BADGE_STYLES[shift.fillState] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {shift.fillState.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openDetail(shift.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        title="View roster & activity"
                      >
                        <Eye size={13} /> Details
                      </button>

                      {shift.fillState !== 'CLOSED' && (
                        shift.isSignedUp ? (
                          <button
                            type="button"
                            onClick={() => handleCancelSignup(shift.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                          >
                            <UserMinus size={13} /> Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={shift.fillState === 'FILLED'}
                            onClick={() => handleSignup(shift.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                          >
                            <UserCheck size={13} /> Sign Up
                          </button>
                        )
                      )}

                      {isCoordinator && (
                        <>
                          {shift.fillState !== 'CLOSED' && (
                            <button
                              type="button"
                              onClick={() => openEditShift(shift)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Edit shift"
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleClose(shift)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title={shift.fillState === 'CLOSED' ? 'Reopen shift' : 'Close shift'}
                          >
                            {shift.fillState === 'CLOSED' ? <Unlock size={13} /> : <Lock size={13} />}
                          </button>
                          {shift.signupCount === 0 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteShift(shift.id)}
                              className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Delete shift"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <p>
          Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} total shifts)
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium disabled:opacity-40"
          >
            <ChevronLeft size={14} /> Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium disabled:opacity-40"
          >
            Next <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Create/Edit Shift Modal */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingShift ? 'Edit Shift' : 'Create Shift'}
              </h3>
              <button type="button" onClick={() => setShowShiftModal(false)} className="text-slate-400">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveShift} className="mt-4 space-y-3">
              {!editingShift && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">Program</label>
                  <select
                    required
                    value={form.programId}
                    onChange={(e) => setForm({ ...form, programId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select program...</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Start Time</label>
                  <input
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Duration (mins)</label>
                  <input
                    type="number"
                    required
                    min={15}
                    max={1440}
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Headcount</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500}
                    value={form.requiredHeadcount}
                    onChange={(e) => setForm({ ...form, requiredHeadcount: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Location</label>
                <input
                  type="text"
                  required
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Downtown Warehouse - Bay A"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowShiftModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recurring Schedule Modal */}
      {showRecurringModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Generate Recurring Weekly Shifts</h3>
              <button type="button" onClick={() => setShowRecurringModal(false)} className="text-slate-400">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleRecurringSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Program</label>
                <select
                  required
                  value={recForm.programId}
                  onChange={(e) => setRecForm({ ...recForm, programId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select program...</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Start Date</label>
                  <input
                    type="date"
                    required
                    value={recForm.startDate}
                    onChange={(e) => setRecForm({ ...recForm, startDate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Weeks</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={52}
                    value={recForm.weeks}
                    onChange={(e) => setRecForm({ ...recForm, weeks: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Start Time</label>
                  <input
                    type="time"
                    required
                    value={recForm.startTime}
                    onChange={(e) => setRecForm({ ...recForm, startTime: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Duration (mins)</label>
                  <input
                    type="number"
                    required
                    min={15}
                    max={1440}
                    value={recForm.durationMinutes}
                    onChange={(e) => setRecForm({ ...recForm, durationMinutes: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Headcount</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500}
                    value={recForm.requiredHeadcount}
                    onChange={(e) => setRecForm({ ...recForm, requiredHeadcount: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Location</label>
                <input
                  type="text"
                  required
                  value={recForm.location}
                  onChange={(e) => setRecForm({ ...recForm, location: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Holiday Exclusions (YYYY-MM-DD, comma or space separated)
                </label>
                <input
                  type="text"
                  value={recForm.excludedDatesText}
                  onChange={(e) => setRecForm({ ...recForm, excludedDatesText: e.target.value })}
                  placeholder="2027-01-01, 2027-01-18"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {recReport && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <p>
                    <strong>Created:</strong> {recReport.createdCount} ·{' '}
                    <strong>Skipped holidays:</strong> {recReport.skippedHolidayCount} ·{' '}
                    <strong>Duplicates skipped:</strong> {recReport.duplicateCount}
                  </p>
                  {recReport.duplicates.length > 0 && (
                    <p className="mt-1 text-amber-700">
                      Duplicate dates: {recReport.duplicates.map((d) => d.date).join(', ')}
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRecurringModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Generating...' : 'Generate Shifts'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shift Details Modal (Roster & Events) */}
      {(detailShift || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {detailShift ? `${detailShift.program?.name} — ${detailShift.date}` : 'Loading shift...'}
              </h3>
              <button type="button" onClick={() => setDetailShift(null)} className="text-slate-400">
                <X size={20} />
              </button>
            </div>
            {detailLoading ? (
              <p className="py-8 text-sm text-slate-500">Loading roster and history...</p>
            ) : (
              detailShift && (
                <div className="mt-4 space-y-5">
                  <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-slate-500">Time</p>
                      <p className="font-medium">{detailShift.startTime} ({detailShift.durationMinutes}m)</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Location</p>
                      <p className="font-medium">{detailShift.location}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Fill State</p>
                      <p className="font-medium">{detailShift.fillState}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Capacity</p>
                      <p className="font-medium">
                        {detailShift.signupCount} / {detailShift.requiredHeadcount}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">Signed-up Volunteers</h4>
                    {detailShift.signups?.length === 0 ? (
                      <p className="mt-1 text-xs text-slate-500">No volunteers signed up yet.</p>
                    ) : (
                      <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {detailShift.signups.map((sig) => (
                          <li key={sig.id} className="flex items-center justify-between px-3 py-2 text-sm">
                            <span>
                              {sig.user?.name} <span className="text-xs text-slate-400">({sig.user?.email})</span>
                            </span>
                            {isCoordinator && detailShift.fillState !== 'CLOSED' && (
                              <button
                                type="button"
                                onClick={() => handleCancelSignup(detailShift.id, sig.userId)}
                                className="text-xs font-medium text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">Immutable Shift Activity</h4>
                    {isCoordinator && (
                      <form onSubmit={handleAddCoordinatorNote} className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Add an immutable coordinator note..."
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={addingNote || noteText.trim().length < 2}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          {addingNote ? 'Saving...' : 'Add Note'}
                        </button>
                      </form>
                    )}
                    <div className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                      {detailShift.events?.map((ev) => (
                        <div key={ev.id} className="text-xs">
                          <span className="font-semibold text-slate-800">{ev.eventType}</span>{' '}
                          <span className="text-slate-500">
                            · {ev.actor?.name || 'System'} · {new Date(ev.createdAt).toLocaleString()}
                          </span>
                          {ev.note && <p className="text-slate-600">{ev.note}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  )
}
