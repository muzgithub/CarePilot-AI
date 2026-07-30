import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { homePathForRole } from '../utils/roleHome'

export default function RoleHomeRedirect() {
  const { user } = useAuth()
  return <Navigate to={homePathForRole(user?.role)} replace />
}
