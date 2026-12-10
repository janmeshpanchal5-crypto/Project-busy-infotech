import { useEffect, useState, useCallback } from 'react'
import { ShieldCheck, ChevronLeft, ChevronRight } from 'lucide-react'
import { apiRequest } from '../services/api.js'

const EVENT_TYPES = [
  '',
  'CREATED',
  'RECURRING_CREATED',
  'UPDATED',
  'STATUS_CHANGED',
  'SIGNUP_ADDED',
  'SIGNUP_CANCELLED',
  'COORDINATOR_NOTE',
  'CLOSED',
  'REOPENED',
  'DELETED',
]

export default function Activity() {
  const [items, setItems] = useState([])
  const [programs, setPrograms] = useState([])
  const [eventType, setEventType] = useState('')
  const [programId, setProgramId] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadEvents = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' })
      if (eventType) params.set('eventType', eventType)
      if (programId) params.set('programId', programId)
      const data = await apiRequest(`/api/activity?${params.toString()}`)
      setItems(data.items || [])
      setTotal(data.total || 0)
      setTotalPages(data.totalPages || 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [page, eventType, programId])

  useEffect(() => {
    apiRequest('/api/programs?includeArchived=true')
      .then((d) => setPrograms(d.programs || []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Shift Activity History</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
            <ShieldCheck size={16} className="text-emerald-600" />
            Append-only immutable audit log of shift creation, status changes, signups, cancellations, and coordinator notes.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={programId}
            onChange={(e) => {
              setProgramId(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All programs</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {EVENT_TYPES.map((t) => (
              <option key={t || 'ALL'} value={t}>
                {t ? t.replace('_', ' ') : 'All event types'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Shift</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Details / Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading activity history...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No activity events found.
                </td>
              </tr>
            ) : (
              items.map((ev) => (
                <tr key={ev.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {new Date(ev.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                      {ev.eventType}
                    </span>
                    {(ev.oldState || ev.newState) && (
                      <p className="mt-1 text-xs text-slate-500">
                        {ev.oldState || '—'} → {ev.newState || '—'}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{ev.shift?.programName || 'Program'}</p>
                    <p className="text-xs text-slate-500">
                      {ev.shift?.date} {ev.shift?.startTime} · {ev.shift?.location}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {ev.actor ? `${ev.actor.name} (${ev.actor.role})` : 'System'}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-700">{ev.note || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <p>
          Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} events)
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
    </div>
  )
}
