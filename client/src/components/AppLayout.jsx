import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  LayoutDashboard,
  FolderKanban,
  CalendarDays,
  Users,
  Bell,
  History,
  LogOut,
  Menu,
  X,
  CalendarCheck2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'

export default function AppLayout() {
  const { user, isCoordinator, logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  const links = [
    { to: '/', label: 'Dashboard', Icon: LayoutDashboard, end: true },
    { to: '/programs', label: 'Programs', Icon: FolderKanban },
    { to: '/shifts', label: 'Shifts', Icon: CalendarDays },
    ...(isCoordinator
      ? [
          { to: '/volunteers', label: 'Volunteers', Icon: Users },
          { to: '/alerts', label: 'Alerts', Icon: Bell },
        ]
      : []),
    { to: '/activity', label: 'Activity History', Icon: History },
  ]

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Mobile Header */}
      <header className="flex items-center justify-between bg-slate-950 px-4 py-3 text-white md:hidden">
        <div className="flex items-center gap-2 font-bold">
          <CalendarCheck2 size={20} className="text-indigo-400" />
          <span>Volunteer Hub</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileOpen ? 'block' : 'hidden'
        } w-full shrink-0 flex-col justify-between bg-slate-950 p-5 text-white md:flex md:min-h-screen md:w-64`}
      >
        <div>
          <div className="mb-8 hidden items-center gap-2.5 md:flex">
            <CalendarCheck2 size={22} className="text-indigo-400" />
            <h1 className="text-xl font-bold tracking-tight">Volunteer Hub</h1>
          </div>

          <nav className="flex flex-col gap-1.5">
            {links.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`
                }
              >
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="mt-8 border-t border-slate-800 pt-4">
          <div className="rounded-lg bg-slate-900 p-3">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
            <span
              className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                isCoordinator
                  ? 'bg-indigo-500/20 text-indigo-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {user?.role}
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-800 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-900 hover:text-white"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-5 md:p-8">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
