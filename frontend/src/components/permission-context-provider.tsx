import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiError, apiRequest } from '../lib/api-client'
import { authClient } from '../lib/auth-client'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { PermissionContext, type MembershipPermissionData, type PermissionContextValue } from './permission-context'

type PermissionResponse = { data: MembershipPermissionData }
type PermissionLoad = { key: string; status: PermissionContextValue['status']; data: MembershipPermissionData | null; error: string }

export function PermissionContextProvider({ children }: { children: ReactNode }) {
  const { data: session } = authClient.useSession()
  const { activeOrganization } = useOrganizationContext()
  const key = `${session?.user.id ?? ''}:${activeOrganization.id}`
  const [load, setLoad] = useState<PermissionLoad | null>(null)

  useEffect(() => {
    let cancelled = false
    apiRequest<PermissionResponse>('/api/me/permissions').then((response) => {
      if (cancelled) return
      const data = response?.data
      if (!data || !Array.isArray(data.permissions) || !data.roles || !Array.isArray(data.roles.additional)) {
        setLoad({ key, status: 'error', data: null, error: 'The permission response had an unexpected format.' })
        return
      }
      setLoad({ key, status: 'ready', data, error: '' })
    }).catch((error: unknown) => {
      if (cancelled) return
      const status = error instanceof ApiError && error.status === 401 ? 'unauthorized'
        : error instanceof ApiError && error.status === 403 ? 'forbidden' : 'error'
      setLoad({ key, status, data: null, error: error instanceof Error ? error.message : 'Membership permissions could not be loaded.' })
    })
    return () => { cancelled = true }
  }, [key])

  const current = load?.key === key ? load : null
  const permissionSet = useMemo(() => new Set(current?.data?.permissions ?? []), [current?.data?.permissions])
  const value: PermissionContextValue = {
    status: current?.status ?? 'loading',
    error: current?.error ?? '',
    permissions: permissionSet,
    roles: current?.data?.roles ?? null,
    assignedBranch: current?.data?.assignedBranch ?? null,
    hasPermission: (permission) => permissionSet.has(permission),
    hasAnyPermission: (...permissions) => permissions.some((permission) => permissionSet.has(permission)),
  }

  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>
}
