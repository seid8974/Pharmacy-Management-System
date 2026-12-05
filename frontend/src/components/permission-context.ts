import { createContext } from 'react'

export type MembershipPermissionData = {
  roles: { primary: string; additional: string[] }
  permissions: string[]
  assignedBranch: { id: string; name: string } | null
}

export type PermissionContextValue = {
  status: 'loading' | 'ready' | 'unauthorized' | 'forbidden' | 'error'
  error: string
  permissions: ReadonlySet<string>
  roles: MembershipPermissionData['roles'] | null
  assignedBranch: MembershipPermissionData['assignedBranch']
  hasPermission: (permission: string) => boolean
  hasAnyPermission: (...permissions: string[]) => boolean
}

export const PermissionContext = createContext<PermissionContextValue | null>(null)
