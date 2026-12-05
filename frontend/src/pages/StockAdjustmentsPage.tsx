import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowDownRight, ArrowUpRight, Check, ClipboardList, Eye, LoaderCircle, Plus, ShieldAlert } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { CatalogDialog } from '../features/catalog/CatalogDialog'
import { createAdjustment, getAdjustment, getInventoryError, listAdjustments, listInventory, type InventoryRecord, type Pagination, type StockAdjustment } from '../features/inventory/inventory-api'
import type { BranchOption } from '../components/organization-context'

type AdjustmentRow = { medicineId: string; batchId: string; actualQuantity: string; notes: string }
type AdjustmentForm = { branchId: string; reason: string; notes: string; items: AdjustmentRow[] }
type AdjustmentPageData = { key: string; items: StockAdjustment[]; pagination: Pagination }
type BatchInventory = { branchId: string; items: InventoryRecord[] }

const initialRow = (): AdjustmentRow => ({ medicineId: '', batchId: '', actualQuantity: '', notes: '' })

export function StockAdjustmentsPage() {
  const { activeOrganization, branches, branchLoadState, branchError, activeBranchId, activeBranchName, assignedBranchId, canSelectAllBranches } = useOrganizationContext()
  const effectiveBranchId = activeBranchId ?? (branchLoadState === 'assigned-only' ? assignedBranchId : null)
  const scopeKey = `${activeOrganization.id}:${effectiveBranchId ?? 'all-accessible'}`
  const [pageData, setPageData] = useState<AdjustmentPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState<StockAdjustment | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [batchInventory, setBatchInventory] = useState<BatchInventory | null>(null)
  const [batchLoading, setBatchLoading] = useState(false)
  const [form, setForm] = useState<AdjustmentForm>({ branchId: '', reason: '', notes: '', items: [initialRow()] })

  const load = useCallback(async (organizationId: string, branchId: string | null, pageNumber: number) => {
    setLoading(true)
    setError('')
    try {
      const result = await listAdjustments({ ...(branchId ? { branchId } : {}), page: pageNumber, limit: 20 })
      setPageData({ key: `${organizationId}:${branchId ?? 'all-accessible'}`, items: result.data, pagination: result.pagination })
    } catch (cause) { setError(getInventoryError(cause)) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void Promise.resolve().then(() => load(activeOrganization.id, effectiveBranchId, page)) }, [activeOrganization.id, effectiveBranchId, page, load])

  useEffect(() => {
    let cancelled = false
    if (formOpen && form.branchId) {
      void Promise.resolve().then(() => {
        if (cancelled) return
        setBatchLoading(true)
        return listInventory({ branchId: form.branchId }).then((items) => {
          if (!cancelled) setBatchInventory({ branchId: form.branchId, items })
        }).catch((cause) => {
          if (!cancelled) setFormError(getInventoryError(cause))
        }).finally(() => { if (!cancelled) setBatchLoading(false) })
      })
    } else {
      void Promise.resolve().then(() => { if (!cancelled) setBatchInventory(null) })
    }
    return () => { cancelled = true }
  }, [formOpen, form.branchId])

  const current = pageData?.key === scopeKey ? pageData : null
  const branchChoices: BranchOption[] = useMemo(() => {
    if (activeBranchId) return branches.filter((branch) => branch.id === activeBranchId)
    if (branchLoadState === 'assigned-only' && assignedBranchId) return [{ id: assignedBranchId, name: 'Assigned branch' }]
    return branches
  }, [activeBranchId, assignedBranchId, branchLoadState, branches])
  const possibleBranches = useMemo(() => {
    if (activeBranchId) return branches.filter((branch) => branch.id === activeBranchId)
    return branchChoices
  }, [activeBranchId, branchChoices, branches])
  const adjustmentEnabled = branchLoadState === 'ready' || (branchLoadState === 'assigned-only' && Boolean(assignedBranchId))

  function openCreate() {
    const preferredBranch = activeBranchId ?? assignedBranchId ?? (branchChoices.length === 1 ? branchChoices[0].id : '')
    setForm({ branchId: preferredBranch, reason: '', notes: '', items: [initialRow()] })
    setFormError('')
    setNotice('')
    setBatchInventory(null)
    setFormOpen(true)
  }

  function patchRow(index: number, patch: Partial<AdjustmentRow>) {
    setForm((currentForm) => ({ ...currentForm, items: currentForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch, ...(patch.medicineId ? { batchId: '' } : {}) } : row) }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (form.reason.trim().length < 3 || form.reason.trim().length > 200) { setFormError('Reason must be between 3 and 200 characters.'); return }
    if (!form.branchId || !branchChoices.some((branch) => branch.id === form.branchId)) { setFormError('Choose an accessible branch for this adjustment.'); return }
    if (!batchInventory || batchInventory.branchId !== form.branchId) { setFormError('Wait for inventory batches to finish loading.'); return }
    if (!form.items.length) { setFormError('Add at least one batch to adjust.'); return }
    const usedBatches = new Set<string>()
    for (const row of form.items) {
      const quantity = Number(row.actualQuantity)
      const selectedRecord = batchInventory.items.find((record) => record.medicineId === row.medicineId)
      if (!selectedRecord || !row.batchId || !selectedRecord.batches.some((batch) => batch.id === row.batchId)) { setFormError('Choose a medicine and one of its current batches for every adjustment line.'); return }
      if (!Number.isInteger(quantity) || quantity < 0) { setFormError('Actual quantity must be a whole number of zero or more.'); return }
      if (usedBatches.has(row.batchId)) { setFormError('The same inventory batch cannot appear more than once.'); return }
      usedBatches.add(row.batchId)
    }
    setReviewOpen(true)
  }

  async function confirmAdjustment() {
    if (!form.branchId) return
    setSaving(true)
    setFormError('')
    try {
      const result = await createAdjustment({
        branchId: form.branchId,
        reason: form.reason.trim(),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        items: form.items.map((row) => ({ medicineId: row.medicineId, batchId: row.batchId, actualQuantity: Number(row.actualQuantity), ...(row.notes.trim() ? { notes: row.notes.trim() } : {}) })),
      })
      const number = result.data?.adjustmentNumber
      setNotice(number ? `Stock adjustment ${number} was recorded.` : 'Stock adjustment was recorded successfully.')
      setReviewOpen(false)
      setFormOpen(false)
      setPage(1)
      await load(activeOrganization.id, effectiveBranchId, 1)
    } catch (cause) { setFormError(getInventoryError(cause)) }
    finally { setSaving(false) }
  }

  async function openDetail(item: StockAdjustment) {
    try { setDetail(await getAdjustment(item.id)) }
    catch (cause) { setError(getInventoryError(cause)) }
  }

  const selectionBranch = branchChoices.find((branch) => branch.id === form.branchId)
  const currentBatches = batchInventory?.branchId === form.branchId ? batchInventory.items : []
  const currentItems = current?.items ?? []
  const pagination = current?.pagination

  return <div className="catalog-page">
    <div className="catalog-heading"><div><span className="eyebrow">STOCK CONTROL</span><h1>Stock adjustments</h1><p>Reconcile physical batch counts for <strong>{activeOrganization.name}</strong> · {activeBranchName}.</p></div><Button onClick={openCreate} disabled={!adjustmentEnabled}><Plus size={16} /> New adjustment</Button></div>
    {branchError && branchLoadState === 'error' && <div className="catalog-alert catalog-alert-warning"><ShieldAlert size={16} /><span>Branch access information is unavailable; the backend will validate the assigned branch.</span></div>}
    {error && <div className="catalog-alert catalog-alert-error" role="alert"><AlertCircle size={16} /><span>{error}</span><button onClick={() => void load(activeOrganization.id, effectiveBranchId, page)}>Retry</button></div>}
    {notice && <div className="catalog-alert catalog-alert-success" role="status"><Check size={16} /><span>{notice}</span><button onClick={() => setNotice('')}>Dismiss</button></div>}
    <Card className="catalog-table-card">
      <div className="catalog-table-toolbar"><div><h2>Adjustment history</h2><p>Stock changes are committed by the backend and recorded in the movement ledger.</p></div><div className="catalog-scope-chip"><ClipboardList size={14} /> {activeBranchName}</div></div>
      {loading ? <div className="catalog-loading"><LoaderCircle className="spin" size={20} /> Loading adjustments…</div> : error ? <div className="catalog-empty"><AlertCircle size={22} /><strong>Adjustment history could not be loaded</strong><span>{error}</span></div> : currentItems.length === 0 ? <div className="catalog-empty"><ClipboardList size={24} /><strong>No adjustments found</strong><span>No adjustment records are available for this scope.</span></div> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Adjustment</th><th>Branch</th><th>Reason</th><th>Items</th><th>Net change</th><th>Recorded</th><th><span className="sr-only">Details</span></th></tr></thead><tbody>{currentItems.map((adjustment) => <tr key={adjustment.id}><td><strong className="catalog-sku">{adjustment.adjustmentNumber}</strong></td><td>{adjustment.branch.name}</td><td className="catalog-description">{adjustment.reason}</td><td>{adjustment.items.length}</td><td><AdjustmentNet items={adjustment.items} /></td><td>{formatDateTime(adjustment.createdAt)}</td><td><div className="catalog-row-actions"><button aria-label={`View ${adjustment.adjustmentNumber}`} title="View adjustment" onClick={() => void openDetail(adjustment)}><Eye size={15} /></button></div></td></tr>)}</tbody></table></div>}
      {pagination && pagination.totalPages > 1 && <div className="catalog-pagination"><span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} adjustments</span><div><Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>}
    </Card>

    {formOpen && <CatalogDialog title="New stock adjustment" description="Enter the physically counted quantity for each selected batch. The backend calculates and records the stock difference." onClose={() => { if (!saving) { setFormOpen(false); setNotice('') } }} wide>
      <form className="catalog-form" onSubmit={submit}>
        <div className="catalog-form-grid"><label>Branch <span className="required-mark">*</span>{canSelectAllBranches && !activeBranchId ? <select value={form.branchId} onChange={(event) => setForm((currentForm) => ({ ...currentForm, branchId: event.target.value, items: [initialRow()] }))}><option value="">Select a branch</option>{possibleBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select> : <input value={selectionBranch?.name ?? (form.branchId ? 'Assigned branch' : 'No accessible branch')} readOnly aria-readonly="true" />}</label><label>Reason <span className="required-mark">*</span><input required minLength={3} maxLength={200} value={form.reason} placeholder="e.g. Physical count correction" onChange={(event) => setForm((currentForm) => ({ ...currentForm, reason: event.target.value }))} /></label></div>
        <div className="adjustment-lines-heading"><div><h3>Batch count lines</h3><p>Each line adjusts one batch only.</p></div><Button type="button" variant="outline" size="sm" onClick={() => setForm((currentForm) => ({ ...currentForm, items: [...currentForm.items, initialRow()] }))} disabled={!batchInventory || batchLoading}><Plus size={14} /> Add batch</Button></div>
        {batchLoading ? <div className="catalog-loading compact-loading"><LoaderCircle className="spin" size={18} /> Loading branch batches…</div> : !form.branchId ? <p className="catalog-inline-warning">Select a branch to load available batch records.</p> : currentBatches.length === 0 ? <p className="catalog-inline-warning">No inventory batches are available for this branch.</p> : <div className="adjustment-lines">{form.items.map((row, index) => {
          const inventory = currentBatches.filter((record) => record.medicine.isActive && record.batches.length > 0)
          const selectedInventory = inventory.find((record) => record.medicineId === row.medicineId)
          const availableBatches = selectedInventory?.batches.filter((batch) => !form.items.some((other, otherIndex) => otherIndex !== index && other.batchId === batch.id)) ?? []
          const selectedBatch = selectedInventory?.batches.find((batch) => batch.id === row.batchId)
          const actual = row.actualQuantity === '' ? Number.NaN : Number(row.actualQuantity)
          const change = selectedBatch && Number.isInteger(actual) ? actual - selectedBatch.quantity : null
          return <div className="adjustment-line" key={index}><div className="adjustment-line-top"><strong>Line {index + 1}</strong>{form.items.length > 1 && <button type="button" className="catalog-remove-line" onClick={() => setForm((currentForm) => ({ ...currentForm, items: currentForm.items.filter((_, rowIndex) => rowIndex !== index) }))}>Remove</button>}</div><div className="catalog-form-grid"><label>Medicine <span className="required-mark">*</span><select value={row.medicineId} onChange={(event) => patchRow(index, { medicineId: event.target.value })}><option value="">Select medicine</option>{inventory.map((record) => <option key={record.medicineId} value={record.medicineId}>{record.medicine.genericName} · {record.medicine.strength} · {record.medicine.sku}</option>)}</select></label><label>Batch <span className="required-mark">*</span><select value={row.batchId} disabled={!selectedInventory} onChange={(event) => patchRow(index, { batchId: event.target.value })}><option value="">Select batch</option>{availableBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batchNumber} · current {batch.quantity} · expires {formatDate(batch.expiryDate)}</option>)}</select></label><label>Actual quantity counted <span className="required-mark">*</span><input type="number" min="0" step="1" value={row.actualQuantity} onChange={(event) => patchRow(index, { actualQuantity: event.target.value })} /></label><label>Change preview <span className="field-optional">Calculated from batch count</span><input readOnly aria-readonly="true" value={change === null ? '—' : change > 0 ? `+${change} units` : `${change} units`} /></label><label className="adjustment-notes-field">Line notes <span className="field-optional">Optional</span><input value={row.notes} onChange={(event) => patchRow(index, { notes: event.target.value })} /></label></div></div>
        })}</div>}
        <label>Adjustment notes <span className="field-optional">Optional</span><textarea rows={2} value={form.notes} onChange={(event) => setForm((currentForm) => ({ ...currentForm, notes: event.target.value }))} /></label>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving || batchLoading || currentBatches.length === 0}>Review stock change</Button></div>
      </form>
    </CatalogDialog>}

    {reviewOpen && <CatalogDialog title="Confirm stock adjustment" description="This action changes batch and inventory quantities." onClose={() => { if (!saving) setReviewOpen(false) }}><div className="catalog-detail"><p><strong>{form.reason}</strong> · {selectionBranch?.name ?? 'Branch'} · {form.items.length} batch{form.items.length === 1 ? '' : 'es'}</p><ul className="adjustment-review-list">{form.items.map((row, index) => { const inventory = currentBatches.find((record) => record.medicineId === row.medicineId); const batch = inventory?.batches.find((item) => item.id === row.batchId); const change = batch ? Number(row.actualQuantity) - batch.quantity : null; return <li key={`${row.batchId}-${index}`}><strong>{inventory?.medicine.genericName ?? 'Medicine'} · {batch?.batchNumber ?? 'Batch'}</strong><span>{batch?.quantity ?? '—'} → {row.actualQuantity} units {change !== null && `(${change > 0 ? '+' : ''}${change})`}</span></li> })}</ul>{formError && <p className="form-error" role="alert">{formError}</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setReviewOpen(false)} disabled={saving}>Back to edit</Button><Button className="button-danger" onClick={() => void confirmAdjustment()} disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />} Confirm adjustment</Button></div></div></CatalogDialog>}

    {detail && <CatalogDialog title={detail.adjustmentNumber} description={`${detail.branch.name} · ${formatDateTime(detail.createdAt)}`} onClose={() => setDetail(null)} wide><div className="catalog-detail"><div className="catalog-detail-grid"><span><small>Reason</small><strong>{detail.reason}</strong></span><span><small>Notes</small><strong>{detail.notes || '—'}</strong></span><span><small>Branch</small><strong>{detail.branch.name}</strong></span><span><small>Items</small><strong>{detail.items.length}</strong></span></div><h3>Adjusted batches</h3><div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Medicine</th><th>Batch</th><th>System</th><th>Actual</th><th>Difference</th><th>Notes</th></tr></thead><tbody>{detail.items.map((item) => <tr key={item.id}><td>{item.medicine.genericName} · {item.medicine.strength}</td><td>{item.batch?.batchNumber ?? '—'}</td><td>{item.systemQuantity}</td><td>{item.actualQuantity}</td><td className={item.difference < 0 ? 'movement-negative' : 'movement-positive'}>{item.difference > 0 ? '+' : ''}{item.difference}</td><td>{item.notes || '—'}</td></tr>)}</tbody></table></div><div className="catalog-form-actions"><Button variant="outline" onClick={() => setDetail(null)}>Close</Button></div></div></CatalogDialog>}
  </div>
}

function AdjustmentNet({ items }: { items: StockAdjustment['items'] }) {
  const net = items.reduce((sum, item) => sum + item.difference, 0)
  return <span className={net < 0 ? 'movement-negative' : net > 0 ? 'movement-positive' : ''}>{net > 0 ? <ArrowUpRight size={13} /> : net < 0 ? <ArrowDownRight size={13} /> : null}{net > 0 ? '+' : ''}{net} units</span>
}
function formatDateTime(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) }
