import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login.jsx'
import AppLayout from './components/AppLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Programs = lazy(() => import('./pages/Programs.jsx'))
const Shifts = lazy(() => import('./pages/Shifts.jsx'))
const Volunteers = lazy(() => import('./pages/Volunteers.jsx'))
const Alerts = lazy(() => import('./pages/Alerts.jsx'))
const Activity = lazy(() => import('./pages/Activity.jsx'))

function PageFallback() {
  return <div className="py-12 text-center text-sm text-slate-500">Loading page...</div>
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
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
                  <Alerts />
                </ProtectedRoute>
              }
            />
            <Route path="/activity" element={<Activity />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
