import { useEffect, useState, useCallback } from 'react'
import { Plus, Archive, RotateCcw, Pencil, Users, CheckCircle2, X } from 'lucide-react'
import { apiRequest } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Programs() {
  const { isCoordinator } = useAuth()
  const [programs, setPrograms] = useState([])
  const [includeArchived, setIncludeArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  // Create / Edit modal state
  const [editingProgram, setEditingProgram] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  // Membership drawer state
  const [memberProgram, setMemberProgram] = useState(null)
  const [members, setMembers] = useState([])
  const [allUsers, setAllUsers] = useState([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [loadingMembers, setLoadingMembers] = useState(false)

  const loadPrograms = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiRequest(`/api/programs?includeArchived=${includeArchived}`)
      setPrograms(data.programs)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [includeArchived])

  useEffect(() => {
    loadPrograms()
  }, [loadPrograms])

  function openCreate() {
    setEditingProgram(null)
    setName('')
    setDescription('')
    setShowForm(true)
    setError('')
  }

  function openEdit(program) {
    setEditingProgram(program)
    setName(program.name)
    setDescription(program.description || '')
    setShowForm(true)
    setError('')
  }

  async function handleSaveProgram(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      if (editingProgram) {
        await apiRequest(`/api/programs/${editingProgram.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, description }),
        })
        setFeedback(`Updated "${name}".`)
      } else {
        await apiRequest('/api/programs', {
          method: 'POST',
          body: JSON.stringify({ name, description }),
        })
        setFeedback(`Created program "${name}".`)
      }
      setShowForm(false)
      await loadPrograms()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleArchiveToggle(program) {
    setError('')
    setFeedback('')
    try {
      const action = program.isArchived ? 'restore' : 'archive'
      await apiRequest(`/api/programs/${program.id}/${action}`, { method: 'POST' })
      setFeedback(`${program.isArchived ? 'Restored' : 'Archived'} "${program.name}".`)
      await loadPrograms()
    } catch (err) {
      setError(err.message)
    }
  }

  async function openMembers(program) {
    setMemberProgram(program)
    setLoadingMembers(true)
    setError('')
    try {
      const [memData, usersData] = await Promise.all([
        apiRequest(`/api/programs/${program.id}/members`),
        isCoordinator ? apiRequest('/api/auth/users') : Promise.resolve({ users: [] }),
      ])
      setMembers(memData.members)
      setAllUsers(usersData.users)
      setSelectedUserId('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingMembers(false)
    }
  }

  async function handleAddMember(e) {
    e.preventDefault()
    if (!selectedUserId || !memberProgram) return
    setError('')
    try {
      await apiRequest(`/api/programs/${memberProgram.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId: selectedUserId }),
      })
      await openMembers(memberProgram)
      await loadPrograms()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRemoveMember(userId) {
    if (!memberProgram) return
    setError('')
    try {
      await apiRequest(`/api/programs/${memberProgram.id}/members/${userId}`, {
        method: 'DELETE',
      })
      await openMembers(memberProgram)
      await loadPrograms()
    } catch (err) {
      setError(err.message)
    }
  }

  const availableUsers = allUsers.filter((u) => !members.some((m) => m.userId === u.id))

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Programs</h2>
          <p className="mt-1 text-sm text-slate-500">
            Organize volunteer initiatives, archive seasonal efforts, and manage member access.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Show archived
          </label>
          {isCoordinator && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus size={16} /> New Program
            </button>
          )}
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

      {loading ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : programs.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No programs found.</p>
          <p className="mt-1 text-xs text-slate-500">
            {isCoordinator
              ? 'Create your first program to start scheduling shifts.'
              : 'Ask a coordinator to add you to an active program.'}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {programs.map((program) => (
            <article
              key={program.id}
              className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-xs ${
                program.isArchived ? 'border-slate-200 bg-slate-50/70 opacity-85' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-semibold text-slate-900">{program.name}</h3>
                  <div className="flex shrink-0 gap-1.5">
                    {program.isMember && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 size={12} /> Member
                      </span>
                    )}
                    {program.isArchived && (
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        Archived
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {program.description || 'No description provided.'}
                </p>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{program.memberCount} members</span>
                  <span>{program.shiftCount} shifts</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openMembers(program)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Users size={14} /> Members
                  </button>

                  {isCoordinator && !program.isArchived && (
                    <button
                      type="button"
                      onClick={() => openEdit(program)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil size={14} /> Edit
                    </button>
                  )}

                  {isCoordinator && (
                    <button
                      type="button"
                      onClick={() => handleArchiveToggle(program)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {program.isArchived ? (
                        <>
                          <RotateCcw size={14} /> Restore
                        </>
                      ) : (
                        <>
                          <Archive size={14} /> Archive
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create/Edit Program Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingProgram ? 'Edit Program' : 'Create Program'}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveProgram} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Program name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Program Members Modal */}
      {memberProgram && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{memberProgram.name} — Members</h3>
                <p className="text-xs text-slate-500">Volunteers must be members to sign up for program shifts.</p>
              </div>
              <button
                type="button"
                onClick={() => setMemberProgram(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            {isCoordinator && !memberProgram.isArchived && (
              <form onSubmit={handleAddMember} className="mt-4 flex gap-2">
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">Select user to add...</option>
                  {availableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email}) — {u.role}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!selectedUserId}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Add
                </button>
              </form>
            )}

            <div className="mt-4 max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
              {loadingMembers ? (
                <p className="p-4 text-sm text-slate-500">Loading members...</p>
              ) : members.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">No members assigned yet.</p>
              ) : (
                members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{m.user?.name}</p>
                      <p className="text-xs text-slate-500">
                        {m.user?.email} · {m.user?.role}
                      </p>
                    </div>
                    {isCoordinator && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.userId)}
                        className="rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
