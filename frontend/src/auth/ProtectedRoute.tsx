import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { authClient } from '../lib/auth-client'
import { OrganizationContextProvider } from '../components/organization-context-provider'
import { PermissionContextProvider } from '../components/permission-context-provider'

export function ProtectedRoute() {
  const location = useLocation()
  const { data: session, isPending, error } = authClient.useSession()

  if (isPending) {
    return <main className="context-screen"><div className="context-message">Checking your pharmacy session…</div></main>
  }

  if (error) {
    return <main className="context-screen"><div className="context-message"><strong>Unable to verify your session</strong><span>{error.message}</span><button onClick={() => window.location.reload()}>Try again</button></div></main>
  }

  if (!session) {
    return <Navigate to="/sign-in" replace state={{ from: location }} />
  }

  return <OrganizationContextProvider><PermissionContextProvider><Outlet /></PermissionContextProvider></OrganizationContextProvider>
}
