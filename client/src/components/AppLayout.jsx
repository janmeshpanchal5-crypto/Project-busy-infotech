import { NavLink, Outlet } from 'react-router-dom'
import { LayoutDashboard, CalendarDays, Users, Bell, History } from 'lucide-react'

const links = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/programs', 'Programs', CalendarDays],
  ['/shifts', 'Shifts', CalendarDays],
  ['/volunteers', 'Volunteers', Users],
  ['/alerts', 'Alerts', Bell],
  ['/activity', 'Activity History', History],
]

export default function AppLayout() {
  return (
    <div className="min-h-screen md:flex">
      <aside className="w-full bg-slate-950 p-5 text-white md:min-h-screen md:w-64">
        <h1 className="mb-8 text-xl font-bold">Volunteer Hub</h1>
        <nav className="flex flex-wrap gap-2 md:flex-col">
          {links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} className={({isActive}) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 ${isActive ? 'bg-slate-800' : 'text-slate-300 hover:bg-slate-900'}`
            }>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-6 md:p-8"><Outlet /></main>
    </div>
  )
}
