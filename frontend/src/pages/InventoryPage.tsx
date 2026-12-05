import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Boxes, CalendarClock, ChevronDown, Eye, LoaderCircle, PackageSearch, RefreshCw, Search, ShieldAlert } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { CatalogDialog } from '../features/catalog/CatalogDialog'
import { getInventory, getInventoryError, listInventory, type InventoryBatch, type InventoryRecord } from '../features/inventory/inventory-api'

type InventorySnapshot = { key: string; records: InventoryRecord[] }
const emptyRecords: InventoryRecord[] = []

export function InventoryPage() {
  const { activeOrganization, branches, branchLoadState, branchError, activeBranchId, activeBranchName, canSelectAllBranches, assignedBranchId, selectBranch } = useOrganizationContext()
  const effectiveBranchId = activeBranchId ?? (branchLoadState === 'assigned-only' ? assignedBranchId : null)
  const scopeKey = `${activeOrganization.id}:${effectiveBranchId ?? 'all-accessible'}`
  const [snapshot, setSnapshot] = useState<InventorySnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [stockFilter, setStockFilter] = useState('all')
  const [detail, setDetail] = useState<InventoryRecord | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const load = useCallback(async (organizationId: string, branchId: string | null) => {
    setLoading(true)
    setError('')
    try {
      const records = await listInventory(branchId ? { branchId } : {})
      setSnapshot({ key: `${organizationId}:${branchId ?? 'all-accessible'}`, records })
    } catch (cause) {
      setError(getInventoryError(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void Promise.resolve().then(() => load(activeOrganization.id, effectiveBranchId)) }, [activeOrganization.id, effectiveBranchId, load])

  const records = useMemo(() => snapshot?.key === scopeKey ? snapshot.records : emptyRecords, [scopeKey, snapshot])
  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase()
    return records.filter((record) => {
      const status = inventoryStatus(record)
      const searchable = [record.medicine.genericName, record.medicine.brandName, record.medicine.sku, record.medicine.barcode, record.branch.name, ...record.batches.map((batch) => batch.batchNumber)].some((value) => value?.toLowerCase().includes(text))
      return (!text || searchable) && (stockFilter === 'all' || status === stockFilter)
    })
  }, [records, query, stockFilter])

  async function openDetail(record: InventoryRecord) {
    setDetailLoading(true)
    try { setDetail(await getInventory(record.id)) }
    catch (cause) { setError(getInventoryError(cause)) }
    finally { setDetailLoading(false) }
  }

  const lowStockCount = records.filter((record) => inventoryStatus(record) === 'low').length
  const outOfStockCount = records.filter((record) => inventoryStatus(record) === 'out').length
  const expiringCount = records.flatMap((record) => record.batches).filter((batch) => daysUntil(batch.expiryDate) <= 90).length

  return <div className="catalog-page">
    <div className="catalog-heading"><div><span className="eyebrow">STOCK CONTROL</span><h1>Inventory</h1><p>On-hand summaries and batch details for <strong>{activeOrganization.name}</strong> · {activeBranchName}.</p></div><Button variant="outline" onClick={() => void load(activeOrganization.id, effectiveBranchId)}><RefreshCw size={15} /> Refresh</Button></div>
    {branchError && branchLoadState === 'error' && <div className="catalog-alert catalog-alert-warning"><ShieldAlert size={16} /><span>Branch names could not be loaded. The backend will enforce your assigned-branch scope on this inventory request.</span></div>}
    {error && <div className="catalog-alert catalog-alert-error" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" onClick={() => void load(activeOrganization.id, effectiveBranchId)}>Retry</button></div>}
    <div className="catalog-stats"><Card className="catalog-stat-card"><span className="catalog-stat-icon"><Boxes size={17} /></span><span><small>Medicine / branch records</small><strong>{loading ? '—' : records.length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-amber"><ShieldAlert size={17} /></span><span><small>Low stock</small><strong>{loading ? '—' : lowStockCount}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-red"><PackageSearch size={17} /></span><span><small>Out of stock</small><strong>{loading ? '—' : outOfStockCount}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-blue"><CalendarClock size={17} /></span><span><small>Batches expiring ≤90 days</small><strong>{loading ? '—' : expiringCount}</strong></span></Card></div>
    <Card className="catalog-table-card">
      <div className="catalog-table-toolbar"><div><h2>Inventory by branch</h2><p>On-hand quantity is the branch summary; batch quantities are shown separately in details.</p></div><label className="catalog-search"><Search size={15} /><input aria-label="Search inventory" placeholder="Medicine, SKU, branch or batch" value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>/</kbd></label></div>
      <div className="catalog-filters"><label><span className="sr-only">Filter by stock status</span><select aria-label="Filter by stock status" value={stockFilter} onChange={(event) => setStockFilter(event.target.value)}><option value="all">All stock statuses</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="healthy">Healthy</option></select><ChevronDown size={13} /></label>{branchLoadState === 'ready' && branches.length > 1 && <label><span className="sr-only">Filter by branch</span><select aria-label="Filter by branch" value={activeBranchId ?? 'all'} onChange={(event) => selectBranch(event.target.value)}>{canSelectAllBranches && <option value="all">All accessible branches</option>}{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><ChevronDown size={13} /></label>}</div>
      {loading ? <div className="catalog-loading"><LoaderCircle className="spin" size={20} /> Loading inventory…</div> : error ? <div className="catalog-empty"><AlertCircle size={22} /><strong>Inventory could not be loaded</strong><span>{error}</span><Button variant="outline" size="sm" onClick={() => void load(activeOrganization.id, effectiveBranchId)}><RefreshCw size={14} /> Try again</Button></div> : filtered.length === 0 ? <div className="catalog-empty"><Boxes size={24} /><strong>{records.length ? 'No matching inventory' : 'No inventory records'}</strong><span>{records.length ? 'Adjust your search, status or branch filter.' : 'Inventory appears after stock is received or otherwise recorded by supported pharmacy workflows.'}</span></div> : <div className="catalog-table-wrap"><table className="catalog-table inventory-table"><thead><tr><th>Medicine</th><th>Branch</th><th>On hand</th><th>Reorder point</th><th>Batches</th><th>Nearest expiry</th><th>Status</th><th><span className="sr-only">Details</span></th></tr></thead><tbody>{filtered.map((record) => <tr key={record.id}><td><div className="catalog-name-cell"><span className="catalog-row-icon"><Boxes size={16} /></span><span><strong>{record.medicine.genericName}</strong><small>{record.medicine.brandName} · {record.medicine.strength} · {record.medicine.sku}</small></span></div></td><td>{record.branch.name}</td><td><strong className="inventory-on-hand">{record.stockQuantity}</strong></td><td>{record.minimumStock}</td><td>{record.batches.length}</td><td>{nearestExpiry(record.batches)}</td><td><span className={`catalog-status ${inventoryStatus(record) === 'out' ? 'is-inactive' : inventoryStatus(record) === 'low' ? 'is-low' : 'is-active'}`}><i />{statusLabel(record)}</span></td><td><div className="catalog-row-actions"><button aria-label={`View batches for ${record.medicine.genericName}`} title="View inventory and batches" onClick={() => void openDetail(record)}><Eye size={15} /></button></div></td></tr>)}</tbody></table></div>}
      {!loading && !error && records.length > 0 && <div className="catalog-table-footer">Showing {filtered.length} of {records.length} medicine / branch records · {activeBranchName}</div>}
    </Card>

    {detailLoading && <div className="catalog-alert" role="status"><LoaderCircle className="spin" size={15} /> Loading inventory details…</div>}
    {detail && <CatalogDialog title={`${detail.medicine.genericName} · ${detail.medicine.strength}`} description={`${detail.branch.name} · ${detail.medicine.sku}`} onClose={() => setDetail(null)} wide>
      <div className="catalog-detail"><div className="catalog-detail-grid"><span><small>Medicine</small><strong>{detail.medicine.brandName}</strong></span><span><small>Branch on-hand summary</small><strong>{detail.stockQuantity} units</strong></span><span><small>Minimum stock</small><strong>{detail.minimumStock} units</strong></span><span><small>Inventory last updated</small><strong>{formatDateTime(detail.updatedAt)}</strong></span></div><h3>Batch records</h3><p>Each batch quantity is independent. The inventory summary above is supplied separately by the backend.</p>{detail.batches.length ? <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Batch</th><th>Quantity</th><th>Purchase cost</th><th>Manufactured</th><th>Expiry</th></tr></thead><tbody>{detail.batches.map((batch) => <tr key={batch.id}><td><strong>{batch.batchNumber}</strong></td><td>{batch.quantity}</td><td>{formatMoney(batch.purchasePrice)}</td><td>{batch.manufacturingDate ? formatDate(batch.manufacturingDate) : '—'}</td><td><span className={daysUntil(batch.expiryDate) < 0 ? 'expiry-expired' : daysUntil(batch.expiryDate) <= 90 ? 'expiry-soon' : ''}>{formatDate(batch.expiryDate)}</span></td></tr>)}</tbody></table></div> : <p>No batch records were returned for this inventory entry.</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setDetail(null)}>Close</Button></div></div>
    </CatalogDialog>}
  </div>
}

function inventoryStatus(record: InventoryRecord) {
  if (record.stockQuantity <= 0) return 'out'
  if (record.stockQuantity <= record.minimumStock) return 'low'
  return 'healthy'
}
function statusLabel(record: InventoryRecord) { return inventoryStatus(record) === 'out' ? 'Out of stock' : inventoryStatus(record) === 'low' ? 'Low stock' : 'Healthy' }
function daysUntil(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? Number.POSITIVE_INFINITY : Math.ceil((date.getTime() - Date.now()) / 86_400_000) }
function nearestExpiry(batches: InventoryBatch[]) {
  const batch = [...batches].filter((item) => item.quantity > 0).sort((left, right) => new Date(left.expiryDate).getTime() - new Date(right.expiryDate).getTime())[0]
  return batch ? <span className={daysUntil(batch.expiryDate) < 0 ? 'expiry-expired' : daysUntil(batch.expiryDate) <= 90 ? 'expiry-soon' : ''}>{formatDate(batch.expiryDate)}</span> : '—'
}
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) }
function formatDateTime(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) }
function formatMoney(value: number | string | null) { const amount = value == null ? Number.NaN : Number(value); return Number.isFinite(amount) ? new Intl.NumberFormat(undefined, { style: 'currency', currency: 'ETB', maximumFractionDigits: 2 }).format(amount) : '—' }
