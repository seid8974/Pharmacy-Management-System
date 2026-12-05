import { useContext } from 'react'
import { PermissionContext } from '../components/permission-context'

export function usePermissions() {
  const value = useContext(PermissionContext)
  if (!value) throw new Error('usePermissions must be used inside PermissionContextProvider')
  return value
}
