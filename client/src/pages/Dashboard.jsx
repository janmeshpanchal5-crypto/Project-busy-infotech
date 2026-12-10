import StatCard from '../components/StatCard.jsx'

export default function Dashboard() {
  return (
    <div>
      <h2 className="text-2xl font-bold">Dashboard</h2>
      <p className="mt-1 text-slate-500">Volunteer scheduling overview</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Shifts this week" />
        <StatCard label="Open shifts this week" />
        <StatCard label="Signups this week" />
        <StatCard label="Shifts closed this week" />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-white p-5"><h3 className="font-semibold">Shift fill states</h3><p className="mt-3 text-sm text-slate-500">Chart implementation pending.</p></section>
        <section className="rounded-xl border bg-white p-5"><h3 className="font-semibold">Signups over the last eight weeks</h3><p className="mt-3 text-sm text-slate-500">Chart implementation pending.</p></section>
      </div>
    </div>
  )
}
