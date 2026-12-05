import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, BadgeAlert, Boxes, Building2, ChartNoAxesCombined, CircleAlert, ClipboardList, FlaskConical, LoaderCircle, ReceiptText, RefreshCw, ShieldCheck, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui/card'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { usePermissions } from '../hooks/use-permissions'
import { authClient } from '../lib/auth-client'
import { ApiError } from '../lib/api-client'
import { getDashboardReport, getInventoryOverview, type DashboardReport } from '../features/dashboard/dashboard-api'

type LoadResult<T> = { status: 'loading' | 'ready' | 'forbidden' | 'error'; data: T | null; error: string; key?: string }
type InventoryOverview = Awaited<ReturnType<typeof getInventoryOverview>>
const initialLoad = <T,>(): LoadResult<T> => ({ status: 'loading', data: null, error: '' })

export function DashboardPage() {
  const { activeOrganization, activeBranchName, activeBranchId, branchLoadState } = useOrganizationContext()
  const { data: session } = authClient.useSession()
  const { status: permissionStatus, error: permissionError, hasPermission } = usePermissions()
  const [report, setReport] = useState<LoadResult<DashboardReport>>(initialLoad)
  const [inventory, setInventory] = useState<LoadResult<InventoryOverview>>(initialLoad)
  const [retryIndex, setRetryIndex] = useState(0)
  const canViewReports = hasPermission('VIEW_REPORTS')
  const canViewInventory = hasPermission('VIEW_INVENTORY')
  const dataKey = `${activeOrganization.id}:${activeBranchId ?? 'all'}:${retryIndex}`
  const greetingName = session?.user.name?.trim().split(/\s+/)[0] ?? 'there'
  const today = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date()), [])

  const reload = useCallback(() => setRetryIndex((value) => value + 1), [])
  useEffect(() => {
    let cancelled = false
    if (permissionStatus !== 'ready') return () => { cancelled = true }
    if (canViewReports) {
      getDashboardReport(activeBranchId).then((data) => {
        if (!cancelled) setReport({ key: dataKey, status: 'ready', data, error: '' })
      }).catch((error: unknown) => {
        if (!cancelled) setReport({ key: dataKey, status: error instanceof ApiError && error.status === 403 ? 'forbidden' : 'error', data: null, error: error instanceof Error ? error.message : 'Dashboard report could not be loaded.' })
      })
    }

    if (canViewInventory) {
      getInventoryOverview(activeBranchId).then((data) => {
        if (!cancelled) setInventory({ key: dataKey, status: 'ready', data, error: '' })
      }).catch((error: unknown) => {
        if (!cancelled) setInventory({ key: dataKey, status: error instanceof ApiError && error.status === 403 ? 'forbidden' : 'error', data: null, error: error instanceof Error ? error.message : 'Inventory summary could not be loaded.' })
      })
    }
    return () => { cancelled = true }
  }, [activeOrganization.id, activeBranchId, canViewInventory, canViewReports, dataKey, permissionStatus])

  const reportState: LoadResult<DashboardReport> = report.key === dataKey ? report : { status: permissionStatus === 'ready' && !canViewReports ? 'forbidden' : 'loading', data: null, error: '' }
  const inventoryState: LoadResult<InventoryOverview> = inventory.key === dataKey ? inventory : { status: permissionStatus === 'ready' && !canViewInventory ? 'forbidden' : 'loading', data: null, error: '' }

  const canShowSales = canViewReports && hasPermission('VIEW_SALES')
  const canShowPurchases = canViewReports && hasPermission('VIEW_PURCHASES')
  const canShowProfit = canViewReports
  const hasAnyDashboardContent = canShowSales || canShowPurchases || canShowProfit || canViewInventory
  const formatter = useMemo(() => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'ETB', maximumFractionDigits: 0 }), [])

  return <div className="dashboard-page">
    <div className="page-heading">
      <div><div className="eyebrow">{today} <span className="live-pill"><i /> LIVE DATA</span></div><h1>Welcome, {greetingName} <span className="wave">✳</span></h1><p>{activeOrganization.name} · {activeBranchName}</p></div>
      <button className="date-filter" onClick={reload}><RefreshCw size={15} /> Last 30 days <span className="filter-caret">↻</span></button>
    </div>

    <div className="dashboard-scope"><Building2 size={16} /><span>Data scope: <strong>{activeOrganization.name}</strong> · <strong>{activeBranchName}</strong></span><small>Enforced by the backend for this membership.</small></div>

    {permissionStatus === 'loading' && <StatePanel icon={<LoaderCircle className="dashboard-spin" size={19} />} title="Loading your access" detail="Checking permissions for the active organization…" />}
    {permissionStatus === 'unauthorized' && <StatePanel icon={<ShieldCheck size={19} />} title="Sign-in required" detail="Your session is no longer available. Sign in again to continue." />}
    {permissionStatus === 'forbidden' && <StatePanel icon={<ShieldCheck size={19} />} title="Organization access unavailable" detail={permissionError || 'This membership cannot access the active organization context.'} />}
    {permissionStatus === 'error' && <StatePanel icon={<CircleAlert size={19} />} title="Could not load your access" detail={permissionError || 'Try again after checking your connection.'} action={reload} />}

    {permissionStatus === 'ready' && !hasAnyDashboardContent && <Card className="operational-workspace">
      <div className="workspace-icon"><ClipboardList size={20} /></div><div><span className="section-kicker">YOUR WORKSPACE</span><h2>Operations for your membership</h2><p>No reporting or inventory summary is available for this membership. Use the modules listed in your navigation; every operation is checked by the backend.</p></div>
    </Card>}

    {permissionStatus === 'ready' && hasAnyDashboardContent && <>
      {(canViewReports || canViewInventory) && <section className="metric-grid dashboard-live-grid" aria-label="Available organization metrics">
        {canShowSales && <MetricCard label="Gross sales · 30 days" value={reportState.status === 'ready' ? formatter.format(reportState.data!.sales.grossSales) : undefined} icon={<ReceiptText size={17} />} state={reportState} />}
        {canShowPurchases && <MetricCard label="Purchases · 30 days" value={reportState.status === 'ready' ? formatter.format(reportState.data!.purchases.totalAmount) : undefined} icon={<Truck size={17} />} state={reportState} />}
        {canShowProfit && <MetricCard label="Net profit · 30 days" value={reportState.status === 'ready' ? formatter.format(reportState.data!.profitability.netProfit) : undefined} icon={<ChartNoAxesCombined size={17} />} state={reportState} />}
        {canViewInventory && <MetricCard label="Inventory value" value={inventoryState.status === 'ready' ? formatter.format(inventoryState.data!.inventoryValue) : undefined} icon={<Boxes size={17} />} state={inventoryState} />}
        {canViewInventory && <MetricCard label="Low stock items" value={inventoryState.status === 'ready' ? inventoryState.data!.lowStockCount.toLocaleString() : undefined} icon={<BadgeAlert size={17} />} state={inventoryState} />}
        {canShowSales && reportState.status === 'ready' && <MetricCard label="Sales transactions" value={reportState.data!.sales.transactionCount.toLocaleString()} icon={<FlaskConical size={17} />} state={reportState} />}
      </section>}

      {canViewReports && <Card className="dashboard-report-card">
        <div><span className="section-kicker">REPORTING</span><h2>Organization report</h2><p>Summary figures use the selected branch scope and the last 30 days.</p></div>
        {reportState.status === 'loading' && <InlineState>Loading report data…</InlineState>}
        {reportState.status === 'forbidden' && <InlineState>The backend denied report access for this membership. No report figures are shown.</InlineState>}
        {reportState.status === 'error' && <InlineState>{reportState.error || 'Report data is unavailable.'}</InlineState>}
        {reportState.status === 'ready' && (canShowSales || canShowPurchases) && (!canShowSales || reportState.data!.sales.transactionCount === 0) && (!canShowPurchases || reportState.data!.purchases.purchaseCount === 0) && <InlineState>No sales or purchases were recorded in the last 30 days for this scope.</InlineState>}
        {reportState.status === 'ready' && <div className="dashboard-report-facts">
          {hasPermission('VIEW_SALES') && <span>Sales transactions <strong>{reportState.data!.sales.transactionCount.toLocaleString()}</strong></span>}
          {hasPermission('VIEW_PURCHASES') && <span>Purchases <strong>{reportState.data!.purchases.purchaseCount.toLocaleString()}</strong></span>}
          {canViewInventory && <span>Expiring within 90 days <strong>{reportState.data!.inventory.expiringWithin90Days.toLocaleString()}</strong></span>}
          {!hasPermission('VIEW_SALES') && !hasPermission('VIEW_PURCHASES') && !canViewInventory && <span>Report data loaded successfully for this membership.</span>}
        </div>}
      </Card>}

      {canViewInventory && <Card className="dashboard-report-card">
        <div><span className="section-kicker">INVENTORY</span><h2>Stock overview</h2><p>Counts and inventory value are calculated from the authorized inventory endpoint.</p></div>
        {inventoryState.status === 'loading' && <InlineState>Loading inventory…</InlineState>}
        {inventoryState.status === 'forbidden' && <InlineState>The backend denied inventory access. No inventory figures are shown.</InlineState>}
        {inventoryState.status === 'error' && <InlineState>{inventoryState.error || 'Inventory data is unavailable.'}</InlineState>}
        {inventoryState.status === 'ready' && inventoryState.data!.itemCount === 0 && <InlineState>No inventory records were returned for this scope.</InlineState>}
        {inventoryState.status === 'ready' && inventoryState.data!.itemCount > 0 && <div className="dashboard-report-facts"><span>Inventory records <strong>{inventoryState.data!.itemCount.toLocaleString()}</strong></span><span>Low stock <strong>{inventoryState.data!.lowStockCount.toLocaleString()}</strong></span><span>Inventory value <strong>{formatter.format(inventoryState.data!.inventoryValue)}</strong></span></div>}
      </Card>}
      {(reportState.status === 'error' || inventoryState.status === 'error') && <button className="button dashboard-retry" onClick={reload}><RefreshCw size={14} /> Retry failed data</button>}
    </>}

    {permissionStatus === 'ready' && <section className="dashboard-quick-links" aria-label="Available modules">
      <div className="section-heading"><div><span className="section-kicker">QUICK ACCESS</span><h2>Available modules</h2></div></div>
      <div className="dashboard-link-list">{[
        ...(hasPermission('VIEW_MEDICINES') ? [{ label: 'Medicines', path: '/medicines' }] : []),
        ...(canViewInventory ? [{ label: 'Inventory', path: '/inventory' }] : []),
        ...(hasPermission('VIEW_PURCHASES') ? [{ label: 'Purchases', path: '/purchases' }] : []),
        ...(hasPermission('VIEW_SALES') ? [{ label: 'Reports', path: '/reports' }] : []),
      ].map((item) => <Link className="dashboard-module-link" key={item.path} to={item.path}>{item.label}<ArrowRight size={14} /></Link>)}</div>
    </section>}
    {branchLoadState === 'error' && <div className="dashboard-context-note"><BadgeAlert size={15} /> Branch names could not be loaded. The dashboard request still uses the backend’s authenticated membership scope.</div>}
  </div>
}

function MetricCard({ label, value, icon, state }: { label: string; value?: string; icon: React.ReactNode; state: LoadResult<unknown> }) {
  return <Card className="metric-card dashboard-live-metric"><div className="metric-top"><span>{label}</span><span className="metric-icon blue">{icon}</span></div><div className="metric-value">{state.status === 'ready' ? value : state.status === 'loading' ? <LoaderCircle className="dashboard-spin" size={20} /> : '—'}</div><div className="metric-note">{state.status === 'forbidden' ? 'Not available to this membership' : state.status === 'error' ? 'Data unavailable' : 'Live backend data'}</div></Card>
}

function StatePanel({ icon, title, detail, action }: { icon: React.ReactNode; title: string; detail: string; action?: () => void }) {
  return <Card className="dashboard-state-panel"><span>{icon}</span><div><strong>{title}</strong><p>{detail}</p></div>{action && <button className="button" onClick={action}>Try again</button>}</Card>
}

function InlineState({ children }: { children: React.ReactNode }) {
  return <div className="dashboard-inline-state"><BadgeAlert size={15} />{children}</div>
}
