import { Routes, Route, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import Programs from './pages/Programs.jsx'
import Shifts from './pages/Shifts.jsx'
import Volunteers from './pages/Volunteers.jsx'
import Alerts from './pages/Alerts.jsx'
import Activity from './pages/Activity.jsx'
import Login from './pages/Login.jsx'
import AppLayout from './components/AppLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'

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
                <Alerts />
              </ProtectedRoute>
            }
          />
          <Route path="/activity" element={<Activity />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
