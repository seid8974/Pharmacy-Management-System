import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Building2, ShieldCheck } from 'lucide-react'
import { ApiError, apiRequest } from '../lib/api-client'
import { authClient } from '../lib/auth-client'
import { OrganizationContext, type BranchLoadState, type BranchOption, type OrganizationOption } from './organization-context'

type BranchesResponse = { branches: BranchOption[] }
type BranchLoad = {
  organizationId: string
  status: BranchLoadState
  branches: BranchOption[]
  assignedBranchId: string | null
  error: string
}
const NO_BRANCHES: BranchOption[] = []

export function OrganizationContextProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending: sessionPending, error: sessionError, refetch: refetchSession } = authClient.useSession()
  const { data: organizationData, isPending: organizationsPending, error: organizationsError } = authClient.useListOrganizations()
  const organizations = useMemo(() => {
    if (!Array.isArray(organizationData)) return []
    return organizationData.reduce<OrganizationOption[]>((validOrganizations, organization) => {
      if (organization && typeof organization.id === 'string' && typeof organization.name === 'string') {
        validOrganizations.push(organization)
      }
      return validOrganizations
    }, [])
  }, [organizationData])
  const organizationsMalformed = organizationData != null
    && (!Array.isArray(organizationData) || organizations.length !== organizationData.length)
  // Better Auth may temporarily expose a partial session payload while the
  // session query is refreshing. Treat a missing nested session as no active
  // organization until the next session result arrives.
  const activeOrganizationId = session?.session?.activeOrganizationId ?? null
  const activeOrganization = organizations.find((organization) => organization.id === activeOrganizationId)
  const [organizationBusy, setOrganizationBusy] = useState(false)
  const [organizationError, setOrganizationError] = useState('')
  const [branchLoad, setBranchLoad] = useState<BranchLoad | null>(null)
  const [branchSelections, setBranchSelections] = useState<Record<string, string>>({})
  const autoActivationAttempted = useRef(false)

  const selectOrganization = useCallback(async (organizationId: string) => {
    const organization = organizations.find((candidate) => candidate.id === organizationId)
    if (!organization) {
      setOrganizationError('Choose an organization from your available memberships.')
      return
    }

    setOrganizationError('')
    setOrganizationBusy(true)
    try {
      const result = await authClient.organization.setActive({ organizationId: organization.id })
      if (result.error) {
        setOrganizationError(result.error.message ?? 'The organization could not be selected.')
        return
      }
      await refetchSession()
    } catch {
      setOrganizationError('The authentication service could not be reached. Try selecting the organization again.')
    } finally {
      setOrganizationBusy(false)
    }
  }, [organizations, refetchSession])

  useEffect(() => {
    if (sessionPending || organizationsPending || organizationsError || sessionError || activeOrganizationId) return
    if (organizations.length !== 1 || autoActivationAttempted.current) return
    autoActivationAttempted.current = true
    void selectOrganization(organizations[0].id)
  }, [activeOrganizationId, organizations, organizationsError, organizationsPending, selectOrganization, sessionError, sessionPending])

  useEffect(() => {
    if (!activeOrganizationId) return
    let cancelled = false

    async function loadContext() {
      const [branchesResult, memberResult] = await Promise.allSettled([
        apiRequest<BranchesResponse>('/api/branches'),
        authClient.organization.getActiveMember(),
      ])
      if (cancelled) return

      const assignedBranchId = memberResult.status === 'fulfilled'
        ? memberResult.value.data?.branchId ?? null
        : null

      if (branchesResult.status === 'fulfilled' && Array.isArray(branchesResult.value.branches)) {
        const branches = branchesResult.value.branches.filter((branch) => branch.isActive !== false)
        setBranchLoad({ organizationId: activeOrganizationId!, status: 'ready', branches, assignedBranchId, error: '' })
        return
      }

      const branchError = branchesResult.status === 'rejected' ? branchesResult.reason : null
      const status: BranchLoadState = branchError instanceof ApiError && branchError.status === 403
        ? assignedBranchId ? 'assigned-only' : 'unavailable'
        : 'error'
      const message = branchError instanceof Error ? branchError.message : 'Branch information could not be loaded.'
      setBranchLoad({ organizationId: activeOrganizationId!, status, branches: [], assignedBranchId, error: message })
    }

    void loadContext()
    return () => { cancelled = true }
  }, [activeOrganizationId])

  const currentBranchLoad = branchLoad?.organizationId === activeOrganizationId ? branchLoad : null
  const branchLoadState = currentBranchLoad?.status ?? 'loading'
  const branches = currentBranchLoad?.branches ?? NO_BRANCHES
  const canSelectAllBranches = branchLoadState === 'ready' && branches.length > 1
  const defaultBranchSelection = canSelectAllBranches ? 'all' : branches[0]?.id ?? ''
  const storedBranchSelection = activeOrganizationId ? branchSelections[activeOrganizationId] : undefined
  const storedSelectionIsValid = storedBranchSelection === 'all'
    ? canSelectAllBranches
    : branches.some((branch) => branch.id === storedBranchSelection)
  const branchSelection = storedSelectionIsValid ? storedBranchSelection! : defaultBranchSelection
  const activeBranch = branches.find((branch) => branch.id === branchSelection)

  const selectBranch = useCallback((branchId: string) => {
    if (!activeOrganizationId) return
    if (branchId === 'all' && canSelectAllBranches) {
      setBranchSelections((current) => ({ ...current, [activeOrganizationId]: 'all' }))
      return
    }
    if (branches.some((branch) => branch.id === branchId)) {
      setBranchSelections((current) => ({ ...current, [activeOrganizationId]: branchId }))
    }
  }, [activeOrganizationId, branches, canSelectAllBranches])

  const value = activeOrganization ? ({
    organizations,
    activeOrganization,
    selectOrganization,
    organizationBusy,
    organizationError,
    branches,
    branchLoadState,
    branchError: currentBranchLoad?.error ?? '',
    assignedBranchId: currentBranchLoad?.assignedBranchId ?? null,
    activeBranchId: branchSelection === 'all' || branchSelection === '' ? null : branchSelection,
    activeBranchName: branchSelection === 'all'
      ? 'All branches'
      : activeBranch?.name ?? (branchLoadState === 'assigned-only' ? 'Assigned branch' : branchLoadState === 'loading' ? 'Loading branches…' : branchLoadState === 'error' || branchLoadState === 'unavailable' ? 'Branch unavailable' : branches.length > 0 ? 'Select branch' : 'No active branches'),
    canSelectAllBranches,
    selectBranch,
  }) : null

  if (sessionPending || organizationsPending || organizationBusy) {
    return <main className="context-screen"><div className="context-message">Loading your pharmacy organizations…</div></main>
  }

  if (sessionError || organizationsError || organizationsMalformed) {
    const message = sessionError?.message
      ?? organizationsError?.message
      ?? (organizationsMalformed ? 'The authentication service returned an unexpected organization list.' : 'Organization memberships could not be loaded.')
    return <main className="context-screen"><div className="context-message"><strong>Unable to load pharmacy organizations</strong><span>{message}</span><button onClick={() => window.location.reload()}>Try again</button></div></main>
  }

  if (organizations.length === 0) {
    return <main className="context-screen"><div className="context-message"><Building2 size={24} /><strong>No pharmacy organization available</strong><span>Your signed-in account is not currently a member of an active pharmacy organization.</span></div></main>
  }

  if (!activeOrganization || !value) {
    return <OrganizationChooser organizations={organizations} error={organizationError} busy={organizationBusy} onSelect={selectOrganization} />
  }

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>
}

function OrganizationChooser({ organizations, error, busy, onSelect }: {
  organizations: OrganizationOption[]
  error: string
  busy: boolean
  onSelect: (id: string) => Promise<void>
}) {
  return <main className="context-screen">
    <section className="organization-chooser">
      <div className="brand-mark">Rx</div>
      <span className="eyebrow">PHARMACY WORKSPACE</span>
      <h1>Choose an organization</h1>
      <p>Only organizations associated with your signed-in account are listed.</p>
      <div className="organization-options">{organizations.map((organization) => <button key={organization.id} disabled={busy} onClick={() => void onSelect(organization.id)}>
        <span className="workspace-icon"><Building2 size={17} /></span><span><strong>{organization.name}</strong><small>{organization.slug ?? 'Pharmacy organization'}</small></span><span className="organization-chevron">›</span>
      </button>)}</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="context-security"><ShieldCheck size={16} /> The server validates organization membership when setting the active workspace.</div>
    </section>
  </main>
}
