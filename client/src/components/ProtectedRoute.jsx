import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { homePathForRole } from '../utils/roleHome'
import GlassLoader from './GlassLoader'

export default function ProtectedRoute({ roles, children }) {
  const { user, loading, isAuthenticated } = useAuth()

  if (loading) {
    return (
      <main className="cp-shell grid min-h-screen place-items-center">
        <GlassLoader variant="page" label="Checking session…" />
      </main>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (roles?.length && !roles.includes(user.role)) {
    return <Navigate to={homePathForRole(user.role)} replace />
  }

  if (children) {
    return children
  }

  return <Outlet />
}
