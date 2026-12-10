import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Cell,
} from 'recharts'
import { AlertTriangle } from 'lucide-react'
import StatCard from '../components/StatCard.jsx'
import { apiRequest } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'

const STATE_COLORS = {
  OPEN: '#10b981',
  PARTIALLY_FILLED: '#f59e0b',
  FILLED: '#4f46e5',
  CLOSED: '#64748b',
}

export default function Dashboard() {
  const { isCoordinator } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    apiRequest('/api/dashboard')
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const summary = data?.summary

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Dashboard</h2>
          <p className="mt-1 text-sm text-slate-500">Volunteer scheduling overview and 8-week activity</p>
        </div>

        {isCoordinator && summary?.activeAlertsCount > 0 && (
          <Link
            to="/alerts"
            className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          >
            <AlertTriangle size={16} />
            {summary.activeAlertsCount} understaffed shift{summary.activeAlertsCount === 1 ? '' : 's'} in next 3 days
          </Link>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Shifts this week"
          value={loading ? '—' : summary?.shiftsThisWeek ?? 0}
          detail="Active program shifts Mon–Sun"
        />
        <StatCard
          label="Open / underfilled this week"
          value={loading ? '—' : summary?.openShiftsThisWeek ?? 0}
          detail="Needs volunteer coverage"
        />
        <StatCard
          label="Signups this week"
          value={loading ? '—' : summary?.signupsThisWeek ?? 0}
          detail="New shift registrations"
        />
        <StatCard
          label="Shifts closed this week"
          value={loading ? '—' : summary?.closedShiftsThisWeek ?? 0}
          detail="Locked or completed shifts"
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="font-semibold text-slate-900">Shift fill states</h3>
          <p className="mt-0.5 text-xs text-slate-500">Current distribution across active programs</p>
          <div className="mt-4 h-64">
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">Loading chart...</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.fillStateBreakdown || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {(data?.fillStateBreakdown || []).map((entry) => (
                      <Cell key={entry.state} fill={STATE_COLORS[entry.state] || '#4f46e5'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="font-semibold text-slate-900">Signups over the last eight weeks</h3>
          <p className="mt-0.5 text-xs text-slate-500">Weekly volunteer signup volume</p>
          <div className="mt-4 h-64">
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">Loading chart...</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.eightWeekSignups || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="signups"
                    stroke="#4f46e5"
                    fill="#c7d2fe"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="font-semibold text-slate-900">Program breakdown</h3>
        <p className="mt-0.5 text-xs text-slate-500">Shift coverage and headcount fill rate per active program</p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Program</th>
                <th className="px-4 py-2.5">Shifts</th>
                <th className="px-4 py-2.5">Signups / Required</th>
                <th className="px-4 py-2.5">Fill Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    Loading breakdown...
                  </td>
                </tr>
              ) : (data?.programBreakdown || []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    No active programs found.
                  </td>
                </tr>
              ) : (
                data.programBreakdown.map((row) => (
                  <tr key={row.programId}>
                    <td className="px-4 py-3 font-medium text-slate-900">{row.programName}</td>
                    <td className="px-4 py-3 text-slate-600">{row.shiftCount}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.signupCount} / {row.requiredHeadcount}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${row.fillRatePercent}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium text-slate-700">{row.fillRatePercent}%</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
