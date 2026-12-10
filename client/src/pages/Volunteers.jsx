import { useEffect, useState, useCallback } from 'react'
import { UserPlus, Trash2 } from 'lucide-react'
import { apiRequest } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Volunteers() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [programs, setPrograms] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [assignState, setAssignState] = useState({})

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [usersData, programsData] = await Promise.all([
        apiRequest('/api/auth/users'),
        apiRequest('/api/programs?includeArchived=false'),
      ])
      setUsers(usersData.users)
      setPrograms(programsData.programs)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleRoleChange(userId, role) {
    setError('')
    setFeedback('')
    try {
      await apiRequest(`/api/auth/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      })
      setFeedback('Updated user role.')
      await loadData()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleAddMembership(userId) {
    const programId = assignState[userId]
    if (!programId) return
    setError('')
    setFeedback('')
    try {
      await apiRequest(`/api/programs/${programId}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId }),
      })
      setAssignState((prev) => ({ ...prev, [userId]: '' }))
      setFeedback('Assigned volunteer to program.')
      await loadData()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRemoveMembership(programId, userId) {
    setError('')
    setFeedback('')
    try {
      await apiRequest(`/api/programs/${programId}/members/${userId}`, {
        method: 'DELETE',
      })
      setFeedback('Removed program membership.')
      await loadData()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900">Volunteers & Memberships</h2>
      <p className="mt-1 text-sm text-slate-500">
        Manage registered volunteers, program memberships, and coordinator permissions.
      </p>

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

      <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Signups</th>
              <th className="px-4 py-3">Program Memberships</th>
              <th className="px-4 py-3">Assign Program</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading volunteers...
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const memberProgramIds = new Set(u.memberships.map((m) => m.programId))
                const unassigned = programs.filter((p) => !memberProgramIds.has(p.id))

                return (
                  <tr key={u.id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        disabled={u.id === currentUser?.id}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium disabled:bg-slate-100"
                      >
                        <option value="VOLUNTEER">VOLUNTEER</option>
                        <option value="COORDINATOR">COORDINATOR</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u._count?.signups ?? 0}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.memberships.length === 0 ? (
                          <span className="text-xs text-slate-400">None</span>
                        ) : (
                          u.memberships.map((m) => (
                            <span
                              key={m.programId}
                              className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
                            >
                              {m.program?.name}
                              <button
                                type="button"
                                onClick={() => handleRemoveMembership(m.programId, u.id)}
                                className="text-indigo-500 hover:text-rose-600"
                                title="Remove membership"
                              >
                                <Trash2 size={12} />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <select
                          value={assignState[u.id] || ''}
                          onChange={(e) =>
                            setAssignState((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                        >
                          <option value="">Select program...</option>
                          {unassigned.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!assignState[u.id]}
                          onClick={() => handleAddMembership(u.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          <UserPlus size={12} /> Add
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
