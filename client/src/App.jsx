import { Routes, Route, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import Programs from './pages/Programs.jsx'
import Shifts from './pages/Shifts.jsx'
import Volunteers from './pages/Volunteers.jsx'
import Login from './pages/Login.jsx'
import AppLayout from './components/AppLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'

function ComingSoon({ title }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">Implementation scheduled in upcoming phase.</p>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/programs" element={<Programs />} />
          <Route path="/shifts" element={<Shifts />} />
          <Route
            path="/volunteers"
            element={
              <ProtectedRoute roles={['COORDINATOR']}>
                <Volunteers />
              </ProtectedRoute>
            }
          />
          <Route
            path="/alerts"
            element={
              <ProtectedRoute roles={['COORDINATOR']}>
                <ComingSoon title="Understaffed Alerts" />
              </ProtectedRoute>
            }
          />
          <Route path="/activity" element={<ComingSoon title="Activity History" />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
