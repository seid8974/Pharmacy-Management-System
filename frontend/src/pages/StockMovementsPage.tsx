import { useCallback, useEffect, useState } from 'react'
import { Activity, AlertCircle, ArrowDownRight, ArrowUpRight, ChevronDown, Eye, LoaderCircle, RefreshCw, ShieldAlert } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { CatalogDialog } from '../features/catalog/CatalogDialog'
import { getInventoryError, getMovement, listMovements, type Pagination, type StockMovement, type StockMovementType } from '../features/inventory/inventory-api'

const movementTypes: Array<{ value: StockMovementType | 'all'; label: string }> = [
  { value: 'all', label: 'All movement types' }, { value: 'PURCHASE', label: 'Purchase' }, { value: 'SALE', label: 'Sale' },
  { value: 'TRANSFER_IN', label: 'Transfer in' }, { value: 'TRANSFER_OUT', label: 'Transfer out' }, { value: 'RETURN', label: 'Return' },
  { value: 'ADJUSTMENT', label: 'Adjustment' }, { value: 'DAMAGED', label: 'Damaged' }, { value: 'EXPIRED', label: 'Expired' },
]
type MovementSnapshot = { key: string; items: StockMovement[]; pagination: Pagination }

export function StockMovementsPage() {
  const { activeOrganization, branches, branchLoadState, branchError, activeBranchId, activeBranchName, canSelectAllBranches, assignedBranchId, selectBranch } = useOrganizationContext()
  const effectiveBranchId = activeBranchId ?? (branchLoadState === 'assigned-only' ? assignedBranchId : null)
  const [snapshot, setSnapshot] = useState<MovementSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [type, setType] = useState<StockMovementType | 'all'>('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [detail, setDetail] = useState<StockMovement | null>(null)

  const scopeKey = `${activeOrganization.id}:${effectiveBranchId ?? 'all-accessible'}:${page}:${type}:${startDate}:${endDate}`
  const load = useCallback(async (organizationId: string, branchId: string | null, pageNumber: number, movementType: StockMovementType | 'all', start: string, end: string) => {
    setLoading(true)
    setError('')
    try {
      const result = await listMovements({ ...(branchId ? { branchId } : {}), ...(movementType !== 'all' ? { type: movementType } : {}), ...(start ? { startDate: start } : {}), ...(end ? { endDate: end } : {}), page: pageNumber, limit: 20 })
      setSnapshot({ key: `${organizationId}:${branchId ?? 'all-accessible'}:${pageNumber}:${movementType}:${start}:${end}`, items: result.data, pagination: result.pagination })
    } catch (cause) { setError(getInventoryError(cause)) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void Promise.resolve().then(() => load(activeOrganization.id, effectiveBranchId, page, type, startDate, endDate)) }, [activeOrganization.id, effectiveBranchId, page, type, startDate, endDate, load])

  const current = snapshot?.key === scopeKey ? snapshot : null
  const items = current?.items ?? []
  const pagination = current?.pagination

  async function openDetail(item: StockMovement) {
    try { setDetail(await getMovement(item.id)) }
    catch (cause) { setError(getInventoryError(cause)) }
  }

  const invalidDates = Boolean(startDate && endDate && startDate > endDate)

  return <div className="catalog-page">
    <div className="catalog-heading"><div><span className="eyebrow">STOCK CONTROL</span><h1>Stock movements</h1><p>Read-only stock history for <strong>{activeOrganization.name}</strong> · {activeBranchName}.</p></div><Button variant="outline" onClick={() => void load(activeOrganization.id, effectiveBranchId, page, type, startDate, endDate)}><RefreshCw size={15} /> Refresh</Button></div>
    {branchError && branchLoadState === 'error' && <div className="catalog-alert catalog-alert-warning"><ShieldAlert size={16} /><span>Branch access information is unavailable; the backend will enforce your assigned-branch scope.</span></div>}
    {invalidDates && <div className="catalog-alert catalog-alert-error" role="alert"><AlertCircle size={16} /><span>Start date must be before or equal to end date.</span></div>}
    {error && <div className="catalog-alert catalog-alert-error" role="alert"><AlertCircle size={16} /><span>{error}</span><button onClick={() => void load(activeOrganization.id, effectiveBranchId, page, type, startDate, endDate)}>Retry</button></div>}
    <div className="catalog-stats movement-stats"><Card className="catalog-stat-card"><span className="catalog-stat-icon"><Activity size={17} /></span><span><small>Movements on this page</small><strong>{loading ? '—' : items.length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-green"><ArrowUpRight size={17} /></span><span><small>Inbound on this page</small><strong>{loading ? '—' : items.filter((item) => item.quantity > 0).length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-amber"><ArrowDownRight size={17} /></span><span><small>Outbound on this page</small><strong>{loading ? '—' : items.filter((item) => item.quantity < 0).length}</strong></span></Card></div>
    <Card className="catalog-table-card">
      <div className="catalog-table-toolbar"><div><h2>Movement ledger</h2><p>Movement records are generated by supported pharmacy workflows. This page does not create them.</p></div></div>
      <div className="catalog-filters movement-filters"><label><span className="sr-only">Filter movement type</span><select aria-label="Filter movement type" value={type} onChange={(event) => { setType(event.target.value as StockMovementType | 'all'); setPage(1) }}>{movementTypes.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown size={13} /></label>{branchLoadState === 'ready' && branches.length > 1 && <label><span className="sr-only">Filter branch</span><select aria-label="Select movement branch scope" value={activeBranchId ?? 'all'} onChange={(event) => selectBranch(event.target.value)}><option value="all" disabled={!canSelectAllBranches}>All accessible branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><ChevronDown size={13} /></label>}<label className="movement-date-filter"><span>From</span><input type="date" aria-label="Movement start date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage(1) }} /></label><label className="movement-date-filter"><span>To</span><input type="date" aria-label="Movement end date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage(1) }} /></label></div>
      {loading ? <div className="catalog-loading"><LoaderCircle className="spin" size={20} /> Loading stock movements…</div> : error || invalidDates ? <div className="catalog-empty"><AlertCircle size={22} /><strong>Movement history could not be loaded</strong><span>{error || 'Correct the selected date range and try again.'}</span></div> : items.length === 0 ? <div className="catalog-empty"><Activity size={24} /><strong>No stock movements found</strong><span>No movement records match the selected organization, branch, type and date range.</span></div> : <div className="catalog-table-wrap"><table className="catalog-table movement-table"><thead><tr><th>Date</th><th>Medicine</th><th>Branch</th><th>Movement</th><th>Quantity</th><th>Reference</th><th>Batch</th><th><span className="sr-only">Details</span></th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{formatDateTime(item.createdAt)}</td><td><div className="movement-medicine"><strong>{item.medicine.genericName}</strong><small>{item.medicine.strength} · {item.medicine.sku}</small></div></td><td>{item.branch.name}</td><td><span className="movement-type">{formatType(item.type)}</span></td><td><strong className={item.quantity < 0 ? 'movement-negative' : 'movement-positive'}>{item.quantity > 0 ? '+' : ''}{item.quantity}</strong></td><td>{item.reference || '—'}</td><td>{item.batch?.batchNumber ?? '—'}</td><td><div className="catalog-row-actions"><button aria-label={`View movement ${item.reference ?? item.id}`} title="View movement" onClick={() => void openDetail(item)}><Eye size={15} /></button></div></td></tr>)}</tbody></table></div>}
      {pagination && pagination.totalPages > 1 && <div className="catalog-pagination"><span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} movements</span><div><Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>}
    </Card>
    {detail && <CatalogDialog title={formatType(detail.type)} description={`${detail.medicine.genericName} · ${formatDateTime(detail.createdAt)}`} onClose={() => setDetail(null)}><div className="catalog-detail"><div className="catalog-detail-grid"><span><small>Medicine</small><strong>{detail.medicine.brandName} · {detail.medicine.strength}</strong></span><span><small>Branch</small><strong>{detail.branch.name}</strong></span><span><small>Quantity</small><strong>{detail.quantity > 0 ? '+' : ''}{detail.quantity}</strong></span><span><small>Reference</small><strong>{detail.reference || '—'}</strong></span><span><small>Batch</small><strong>{detail.batch?.batchNumber ?? '—'}</strong></span><span><small>Recorded</small><strong>{formatDateTime(detail.createdAt)}</strong></span></div><div className="catalog-detail-description"><small>Notes</small><p>{detail.notes || 'No notes were returned.'}</p></div><p className="catalog-muted-note">The backend movement record does not include an actor field.</p><div className="catalog-form-actions"><Button variant="outline" onClick={() => setDetail(null)}>Close</Button></div></div></CatalogDialog>}
  </div>
}

function formatType(value: StockMovementType) { return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) }
function formatDateTime(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) }
