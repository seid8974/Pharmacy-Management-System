import { useContext } from 'react'
import { OrganizationContext } from '../components/organization-context'

export function useOrganizationContext() {
  const value = useContext(OrganizationContext)
  if (!value) throw new Error('useOrganizationContext must be used inside OrganizationContextProvider')
  return value
}
