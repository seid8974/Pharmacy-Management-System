import { createContext } from 'react'

export type OrganizationOption = { id: string; name: string; slug?: string }
export type BranchOption = { id: string; name: string; code?: string; isActive?: boolean }
export type BranchLoadState = 'loading' | 'ready' | 'assigned-only' | 'unavailable' | 'error'

export type OrganizationContextValue = {
  organizations: OrganizationOption[]
  activeOrganization: OrganizationOption
  selectOrganization: (organizationId: string) => Promise<void>
  organizationBusy: boolean
  organizationError: string
  branches: BranchOption[]
  branchLoadState: BranchLoadState
  branchError: string
  assignedBranchId: string | null
  activeBranchId: string | null
  activeBranchName: string
  canSelectAllBranches: boolean
  selectBranch: (branchId: string) => void
}

export const OrganizationContext = createContext<OrganizationContextValue | null>(null)
