import { useEffect, useState, useCallback } from 'react'
import { BellRing, CheckCircle2, RotateCcw } from 'lucide-react'
import { apiRequest } from '../services/api.js'

export default function Alerts() {
  const [activeAlerts, setActiveAlerts] = useState([])
  const [dismissedAlerts, setDismissedAlerts] = useState([])
  const [showDismissed, setShowDismissed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const loadAlerts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiRequest('/api/alerts?includeDismissed=true')
      setActiveAlerts(data.activeAlerts || [])
      setDismissedAlerts(data.dismissedAlerts || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAlerts()
  }, [loadAlerts])

  async function handleDismiss(shiftId) {
    setError('')
    setFeedback('')
    try {
      await apiRequest(`/api/alerts/${shiftId}/dismiss`, { method: 'POST' })
      setFeedback('Alert dismissed. It will automatically reappear if a volunteer cancels a signup on this shift.')
      await loadAlerts()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Understaffed Alerts</h2>
          <p className="mt-1 text-sm text-slate-500">
            Shifts starting within the next 3 days that still need volunteers. Dismissed alerts reappear automatically after a relevant cancellation.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={showDismissed}
            onChange={(e) => setShowDismissed(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          Show dismissed ({dismissedAlerts.length})
        </label>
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

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Checking upcoming shifts...
          </div>
        ) : activeAlerts.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-8 text-center">
            <CheckCircle2 className="mx-auto text-emerald-600" size={28} />
            <p className="mt-2 font-semibold text-emerald-900">All clear for the next 3 days!</p>
            <p className="mt-1 text-xs text-emerald-700">No active understaffed shift alerts.</p>
          </div>
        ) : (
          activeAlerts.map((alert) => (
            <div
              key={alert.shiftId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-amber-100 p-2 text-amber-700">
                  <BellRing size={18} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">{alert.programName}</h3>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      Short {alert.shortfall} volunteer{alert.shortfall === 1 ? '' : 's'}
                    </span>
                    {alert.reappearedAfterCancellation && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        <RotateCcw size={12} /> Reappeared after cancellation
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {alert.date} at {alert.startTime} · {alert.location} · Staffing:{' '}
                    <strong>
                      {alert.signupCount} / {alert.requiredHeadcount}
                    </strong>{' '}
                    ({alert.fillState.replace('_', ' ')})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleDismiss(alert.shiftId)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Dismiss Alert
              </button>
            </div>
          ))
        )}
      </div>

      {showDismissed && dismissedAlerts.length > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Dismissed Alerts
          </h3>
          <div className="mt-3 space-y-2">
            {dismissedAlerts.map((alert) => (
              <div
                key={alert.shiftId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600"
              >
                <div>
                  <span className="font-medium text-slate-800">{alert.programName}</span> · {alert.date} at{' '}
                  {alert.startTime} ({alert.signupCount}/{alert.requiredHeadcount})
                </div>
                <span className="text-xs text-slate-400">
                  Dismissed {new Date(alert.dismissedAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
