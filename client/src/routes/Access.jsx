import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.jsx'
import { Empty, Loading, Page, RequestError } from '../components/common/UI.jsx'

export function ProtectedRoute() {
  const { user, loading, error, reload, signedOut } = useAuth()
  const location = useLocation()
  if (loading) return <Loading />
  if (error) return <Page title="Tài khoản"><RequestError error={error} retry={reload} /></Page>
  return user ? <Outlet /> : <Navigate to="/login" state={signedOut ? null : { from: location.pathname + location.search }} replace />
}

export function AdminRoute() {
  const { user } = useAuth()
  return user?.role === 'ADMIN' ? <Outlet /> : <Page title="Quản trị"><Empty title="Tài khoản này không có quyền quản trị" /></Page>
}
