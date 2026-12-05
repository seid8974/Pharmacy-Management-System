import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, Check, ChevronDown, Eye, FileText, LoaderCircle, PackageCheck, Plus, RefreshCw, Search, ShieldAlert, Wallet, XCircle } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { CatalogDialog } from '../features/catalog/CatalogDialog'
import { getCatalogError, listMedicines, type Medicine } from '../features/catalog/catalog-api'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { cancelPurchase, createPurchase, getPurchase, getPurchaseError, listPurchases, listSuppliers, orderPurchase, receivePurchase, recordPurchasePayment, updatePurchase, type Purchase, type PurchaseItemInput, type PurchasePaymentMethod, type PurchaseStatus, type Supplier } from '../features/purchases/purchases-api'
import type { BranchOption } from '../components/organization-context'

type PurchaseLine = { medicineId: string; batchNumber: string; expiryDate: string; quantity: string; unitCost: string; sellingPrice: string }
type PurchaseForm = { branchId: string; supplierId: string; invoiceNumber: string; purchaseDate: string; taxAmount: string; discount: string; notes: string; items: PurchaseLine[] }
type MetaForm = { invoiceNumber: string; purchaseDate: string; taxAmount: string; discount: string; notes: string }
type ReceiptLine = { purchaseItemId: string; quantityToReceive: string }
type PaymentForm = { amount: string; method: PurchasePaymentMethod; reference: string; notes: string }
type DataSnapshot = { organizationId: string; purchases: Purchase[]; suppliers: Supplier[]; medicines: Medicine[] }
const newLine = (): PurchaseLine => ({ medicineId: '', batchNumber: '', expiryDate: '', quantity: '', unitCost: '', sellingPrice: '' })
const emptyPurchase = (branchId = ''): PurchaseForm => ({ branchId, supplierId: '', invoiceNumber: '', purchaseDate: '', taxAmount: '0', discount: '0', notes: '', items: [newLine()] })
const statuses: PurchaseStatus[] = ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED']
const EMPTY_PURCHASES: Purchase[] = []
const EMPTY_SUPPLIERS: Supplier[] = []
const EMPTY_MEDICINES: Medicine[] = []
const paymentMethods: Array<{ value: PurchasePaymentMethod; label: string }> = [
  { value: 'CASH', label: 'Cash' }, { value: 'BANK_TRANSFER', label: 'Bank transfer' }, { value: 'CARD', label: 'Card' },
  { value: 'MOBILE_MONEY', label: 'Mobile money' }, { value: 'OTHER', label: 'Other' },
]

export function PurchasesPage() {
  const { activeOrganization, branches, branchLoadState, activeBranchId, activeBranchName, assignedBranchId } = useOrganizationContext()
  const scopeBranchId = activeBranchId ?? (branchLoadState === 'assigned-only' ? assignedBranchId : null)
  const [snapshot, setSnapshot] = useState<DataSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [supplierError, setSupplierError] = useState('')
  const [medicineError, setMedicineError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseStatus>('all')
  const [detail, setDetail] = useState<Purchase | null>(null)
  const [purchaseOpen, setPurchaseOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [purchaseForm, setPurchaseForm] = useState<PurchaseForm>(emptyPurchase())
  const [metaForm, setMetaForm] = useState<MetaForm | null>(null)
  const [receiptForm, setReceiptForm] = useState<ReceiptLine[]>([])
  const [paymentForm, setPaymentForm] = useState<PaymentForm | null>(null)
  const [confirmAction, setConfirmAction] = useState<'order' | 'cancel' | null>(null)
  const [saving, setSaving] = useState(false)

  const data = snapshot?.organizationId === activeOrganization.id ? snapshot : null
  const purchases = data?.purchases ?? EMPTY_PURCHASES
  const suppliers = data?.suppliers ?? EMPTY_SUPPLIERS
  const medicines = data?.medicines ?? EMPTY_MEDICINES
  const activeSuppliers = suppliers.filter((supplier) => supplier.isActive)
  const activeMedicines = medicines.filter((medicine) => medicine.isActive)

  const load = useCallback(async (organizationId: string) => {
    setLoading(true); setLoadError(''); setSupplierError(''); setMedicineError('')
    const [purchaseResult, supplierResult, medicineResult] = await Promise.allSettled([listPurchases(), listSuppliers(), listMedicines()])
    if (purchaseResult.status === 'rejected') setLoadError(getPurchaseError(purchaseResult.reason))
    if (supplierResult.status === 'rejected') setSupplierError(getPurchaseError(supplierResult.reason))
    if (medicineResult.status === 'rejected') setMedicineError(getCatalogError(medicineResult.reason))
    setSnapshot({ organizationId, purchases: purchaseResult.status === 'fulfilled' ? purchaseResult.value : [], suppliers: supplierResult.status === 'fulfilled' ? supplierResult.value : [], medicines: medicineResult.status === 'fulfilled' ? medicineResult.value : [] })
    setLoading(false)
  }, [])
  useEffect(() => { void Promise.resolve().then(() => load(activeOrganization.id)) }, [activeOrganization.id, load])
  useEffect(() => { void Promise.resolve().then(() => { setNotice(''); setActionError(''); setDetail(null); setPurchaseOpen(false); setReviewOpen(false); setMetaForm(null); setPaymentForm(null); setConfirmAction(null) }) }, [activeOrganization.id])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return purchases.filter((purchase) => (!scopeBranchId || purchase.branchId === scopeBranchId)
      && (statusFilter === 'all' || purchase.status === statusFilter)
      && (!needle || [purchase.purchaseNumber, purchase.invoiceNumber, purchase.supplier.name, purchase.branch.name].some((value) => value?.toLowerCase().includes(needle))))
  }, [purchases, query, scopeBranchId, statusFilter])
  const branchOptions: BranchOption[] = branchLoadState === 'assigned-only' && assignedBranchId
    ? [{ id: assignedBranchId, name: 'Assigned branch' }]
    : branches
  const creationBranches = branchOptions.filter((branch) => !activeBranchId || branch.id === activeBranchId)
  const canCreate = !loading && !supplierError && !medicineError
    && (branchLoadState === 'ready' || branchLoadState === 'assigned-only')
    && creationBranches.length > 0 && activeSuppliers.length > 0 && activeMedicines.length > 0
  const totals = useMemo(() => purchases.reduce((summary, purchase) => {
    summary.total += number(purchase.totalAmount)
    summary.paid += paidAmount(purchase)
    return summary
  }, { total: 0, paid: 0 }), [purchases])

  function openCreate() {
    if (!canCreate) {
      setActionError(purchaseCreationUnavailableMessage(supplierError, activeSuppliers.length, medicineError, activeMedicines.length, branchLoadState, creationBranches.length))
      return
    }
    setNotice(''); setActionError('')
    const branchId = activeBranchId ?? (creationBranches.length === 1 ? creationBranches[0].id : '')
    setPurchaseForm(emptyPurchase(branchId)); setPurchaseOpen(true)
  }
  function patchPurchaseLine(index: number, patch: Partial<PurchaseLine>) {
    setPurchaseForm((form) => ({ ...form, items: form.items.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line) }))
  }
  function validatePurchase(): PurchaseItemInput[] | null {
    if (supplierError || activeSuppliers.length === 0) { setActionError(purchaseCreationUnavailableMessage(supplierError, activeSuppliers.length, medicineError, activeMedicines.length, branchLoadState, creationBranches.length)); return null }
    if (medicineError || activeMedicines.length === 0) { setActionError(purchaseCreationUnavailableMessage(supplierError, activeSuppliers.length, medicineError, activeMedicines.length, branchLoadState, creationBranches.length)); return null }
    if (!purchaseForm.branchId || !creationBranches.some((branch) => branch.id === purchaseForm.branchId)) { setActionError('Choose a branch available to your membership.'); return null }
    if (!activeSuppliers.some((supplier) => supplier.id === purchaseForm.supplierId)) { setActionError('Choose an active supplier returned for this organization.'); return null }
    if (!purchaseForm.items.length) { setActionError('Add at least one medicine item.'); return null }
    const items: PurchaseItemInput[] = []
    for (const line of purchaseForm.items) {
      const quantity = Number(line.quantity); const unitCost = Number(line.unitCost); const sellingPrice = line.sellingPrice ? Number(line.sellingPrice) : null
      if (!activeMedicines.some((medicine) => medicine.id === line.medicineId)) { setActionError('Choose an active medicine returned by the catalog.'); return null }
      if (!line.batchNumber.trim()) { setActionError('Every purchase line needs a batch number.'); return null }
      if (!line.expiryDate || line.expiryDate <= localDateString()) { setActionError('Enter a future expiry date for each batch.'); return null }
      if (!Number.isInteger(quantity) || quantity <= 0) { setActionError('Quantities must be whole numbers greater than zero.'); return null }
      if (!Number.isFinite(unitCost) || unitCost <= 0) { setActionError('Unit cost must be greater than zero.'); return null }
      if (sellingPrice !== null && (!Number.isFinite(sellingPrice) || sellingPrice <= 0)) { setActionError('Selling price must be greater than zero when provided.'); return null }
      items.push({ medicineId: line.medicineId, batchNumber: line.batchNumber.trim(), expiryDate: line.expiryDate, quantity, unitCost, ...(sellingPrice !== null ? { sellingPrice } : {}) })
    }
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0)
    const taxAmount = Number(purchaseForm.taxAmount); const discount = Number(purchaseForm.discount)
    if (!Number.isFinite(taxAmount) || taxAmount < 0 || !Number.isFinite(discount) || discount < 0) { setActionError('Tax and discount must be zero or greater.'); return null }
    if (discount > subtotal + taxAmount) { setActionError('Discount cannot exceed subtotal plus tax.'); return null }
    return items
  }
  function submitPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setActionError('')
    if (!validatePurchase()) return
    setReviewOpen(true)
  }
  async function confirmCreate() {
    const items = validatePurchase(); if (!items) return
    setSaving(true); setActionError('')
    try {
      const purchase = await createPurchase({ branchId: purchaseForm.branchId, supplierId: purchaseForm.supplierId, invoiceNumber: purchaseForm.invoiceNumber.trim() || null, ...(purchaseForm.purchaseDate ? { purchaseDate: purchaseForm.purchaseDate } : {}), taxAmount: Number(purchaseForm.taxAmount), discount: Number(purchaseForm.discount), notes: purchaseForm.notes.trim() || null, items })
      setNotice(`${purchase.purchaseNumber} was created as a draft.`); setReviewOpen(false); setPurchaseOpen(false)
      await load(activeOrganization.id); setDetail(purchase)
    } catch (cause) { setActionError(getPurchaseError(cause)) }
    finally { setSaving(false) }
  }
  async function openDetails(purchase: Purchase) {
    setActionError('')
    try { setDetail(await getPurchase(purchase.id)) }
    catch (cause) { setActionError(getPurchaseError(cause)) }
  }
  async function refreshDetail(id: string, message: string) {
    setNotice(message); await load(activeOrganization.id)
    try { setDetail(await getPurchase(id)) } catch (cause) { setActionError(getPurchaseError(cause)) }
  }
  function beginEdit(purchase: Purchase) {
    setActionError(''); setMetaForm({ invoiceNumber: purchase.invoiceNumber ?? '', purchaseDate: purchase.purchaseDate.slice(0, 10), taxAmount: String(purchase.taxAmount), discount: String(purchase.discount), notes: purchase.notes ?? '' })
  }
  async function submitMeta(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!detail || !metaForm) return
    const taxAmount = Number(metaForm.taxAmount); const discount = Number(metaForm.discount)
    if (taxAmount < 0 || discount < 0 || !Number.isFinite(taxAmount) || !Number.isFinite(discount) || discount > number(detail.subtotal) + taxAmount) { setActionError('Tax and discount must be valid; discount cannot exceed subtotal plus tax.'); return }
    setSaving(true); setActionError('')
    try { const updated = await updatePurchase(detail.id, { invoiceNumber: metaForm.invoiceNumber.trim() || null, ...(metaForm.purchaseDate ? { purchaseDate: metaForm.purchaseDate } : {}), taxAmount, discount, notes: metaForm.notes.trim() || null }); setMetaForm(null); await refreshDetail(detail.id, `${updated.purchaseNumber} was updated.`) }
    catch (cause) { setActionError(getPurchaseError(cause)) }
    finally { setSaving(false) }
  }
  async function performStatusAction() {
    if (!detail || !confirmAction) return
    setSaving(true); setActionError('')
    try {
      const updated = confirmAction === 'order' ? await orderPurchase(detail.id) : await cancelPurchase(detail.id)
      setConfirmAction(null); await refreshDetail(updated.id, `${updated.purchaseNumber} is now ${statusLabel(updated.status)}.`)
    } catch (cause) { setActionError(getPurchaseError(cause)) }
    finally { setSaving(false) }
  }
  function beginReceive(purchase: Purchase) {
    setActionError(''); setReceiptForm(purchase.items.filter((item) => item.quantity > item.receivedQuantity).map((item) => ({ purchaseItemId: item.id, quantityToReceive: '' })))
  }
  async function submitReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!detail) return
    const items = receiptForm.filter((line) => line.quantityToReceive !== '').map((line) => ({ purchaseItemId: line.purchaseItemId, quantityToReceive: Number(line.quantityToReceive) }))
    if (!items.length || items.some((item) => !Number.isInteger(item.quantityToReceive) || item.quantityToReceive <= 0 || item.quantityToReceive > (detail.items.find((row) => row.id === item.purchaseItemId)?.quantity ?? 0) - (detail.items.find((row) => row.id === item.purchaseItemId)?.receivedQuantity ?? 0))) { setActionError('Enter at least one valid received quantity no greater than the remaining quantity.'); return }
    setSaving(true); setActionError('')
    try { const updated = await receivePurchase(detail.id, items); setReceiptForm([]); await refreshDetail(updated.id, `Receipt was recorded for ${updated.purchaseNumber}.`) }
    catch (cause) { setActionError(getPurchaseError(cause)) }
    finally { setSaving(false) }
  }
  function beginPayment() { setActionError(''); setPaymentForm({ amount: '', method: 'CASH', reference: '', notes: '' }) }
  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!detail || !paymentForm) return
    const amount = Number(paymentForm.amount); const outstanding = Math.max(0, number(detail.totalAmount) - paidAmount(detail))
    if (!Number.isFinite(amount) || amount <= 0 || amount > outstanding) { setActionError(`Enter an amount greater than zero and no more than the ${formatMoney(outstanding)} outstanding balance.`); return }
    setSaving(true); setActionError('')
    try { await recordPurchasePayment(detail.id, { amount, method: paymentForm.method, reference: paymentForm.reference.trim() || null, notes: paymentForm.notes.trim() || null }); setPaymentForm(null); await refreshDetail(detail.id, `Payment of ${formatMoney(amount)} was recorded for ${detail.purchaseNumber}.`) }
    catch (cause) { setActionError(getPurchaseError(cause)) }
    finally { setSaving(false) }
  }

  const lineSubtotal = purchaseForm.items.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitCost) || 0), 0)
  const purchaseTax = Number(purchaseForm.taxAmount) || 0; const purchaseDiscount = Number(purchaseForm.discount) || 0
  const purchaseTotal = Math.max(0, lineSubtotal + purchaseTax - purchaseDiscount)
  const summaryStatus = statusFilter === 'all' ? 'All statuses' : statusLabel(statusFilter)
  const detailPayments = detail?.payments ?? []
  const cancelAllowed = detail && ['DRAFT', 'ORDERED'].includes(detail.status) && detail.items.every((item) => item.receivedQuantity === 0) && detailPayments.length === 0

  return <div className="catalog-page">
    <div className="catalog-heading"><div><span className="eyebrow">PROCUREMENT</span><h1>Purchases</h1><p>Purchase orders for <strong>{activeOrganization.name}</strong> · {activeBranchName}.</p></div><Button onClick={openCreate} disabled={!canCreate}><Plus size={16} /> New purchase</Button></div>
    {branchLoadState === 'error' && <div className="catalog-alert catalog-alert-warning"><ShieldAlert size={16} /><span>Branch information is unavailable. The purchase API still enforces your authenticated membership scope.</span></div>}
    {(loadError || actionError || notice) && <div className={`catalog-alert ${loadError || actionError ? 'catalog-alert-error' : 'catalog-alert-success'}`} role={loadError || actionError ? 'alert' : 'status'}>{loadError || actionError ? <AlertCircle size={16} /> : <Check size={16} />}<span>{loadError || actionError || notice}</span>{(loadError || actionError) && <button onClick={() => { if (loadError) void load(activeOrganization.id); setActionError('') }}>Dismiss / retry</button>}</div>}
    {supplierError && <div className="catalog-alert catalog-alert-warning"><AlertCircle size={16} /><span>Supplier choices could not be loaded. {supplierError} New purchase is disabled until an active supplier is available.</span><button type="button" onClick={() => void load(activeOrganization.id)}>Retry</button></div>}
    {!loading && !supplierError && activeSuppliers.length === 0 && <div className="catalog-alert catalog-alert-warning"><AlertCircle size={16} /><span>No active suppliers are available for this organization. Add or reactivate a supplier before creating a purchase.</span></div>}
    {medicineError && <div className="catalog-alert catalog-alert-warning"><AlertCircle size={16} /><span>Medicine choices could not be loaded. {medicineError} New purchase is disabled until active medicines are available.</span><button type="button" onClick={() => void load(activeOrganization.id)}>Retry</button></div>}
    {!loading && !medicineError && activeMedicines.length === 0 && <div className="catalog-alert catalog-alert-warning"><AlertCircle size={16} /><span>No active medicines are available in the organization catalog.</span></div>}
    <div className="catalog-stats purchase-stats"><Card className="catalog-stat-card"><span className="catalog-stat-icon"><FileText size={17} /></span><span><small>Purchases in access scope</small><strong>{loading ? '—' : purchases.length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-blue"><Wallet size={17} /></span><span><small>Purchase totals</small><strong>{loading ? '—' : formatMoney(totals.total)}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-green"><Check size={17} /></span><span><small>Payments recorded</small><strong>{loading ? '—' : formatMoney(totals.paid)}</strong></span></Card></div>
    <Card className="catalog-table-card">
      <div className="catalog-table-toolbar"><div><h2>Purchase register</h2><p>Results are access-scoped by the backend; the branch context filters this returned list when a branch is selected.</p></div><label className="catalog-search"><Search size={15} /><input aria-label="Search purchases" placeholder="Purchase, invoice or supplier" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      <div className="catalog-filters"><label><span className="sr-only">Filter purchase status</span><select aria-label="Filter purchase status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select><ChevronDown size={13} /></label></div>
      {loading ? <div className="catalog-loading"><LoaderCircle className="spin" size={20} /> Loading purchases…</div> : loadError ? <div className="catalog-empty"><AlertCircle size={22} /><strong>Purchases could not be loaded</strong><span>{loadError}</span><Button variant="outline" size="sm" onClick={() => void load(activeOrganization.id)}><RefreshCw size={14} /> Try again</Button></div> : filtered.length === 0 ? <div className="catalog-empty"><FileText size={24} /><strong>{purchases.length ? 'No matching purchases' : 'No purchases found'}</strong><span>{purchases.length ? 'Adjust the search or status filter.' : 'Create a draft purchase to begin the supplier workflow.'}</span>{!purchases.length && canCreate && <Button variant="outline" size="sm" onClick={openCreate}><Plus size={14} /> New purchase</Button>}</div> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Purchase</th><th>Supplier</th><th>Branch</th><th>Status</th><th>Total</th><th>Paid</th><th>Outstanding</th><th>Date</th><th><span className="sr-only">Details</span></th></tr></thead><tbody>{filtered.map((purchase) => <tr key={purchase.id}><td><strong className="catalog-sku">{purchase.purchaseNumber}</strong><small className="catalog-secondary">{purchase.invoiceNumber || 'No invoice number'}</small></td><td>{purchase.supplier.name}</td><td>{purchase.branch.name}</td><td><PurchaseStatusBadge status={purchase.status} /></td><td>{formatMoney(purchase.totalAmount)}</td><td>{formatMoney(paidAmount(purchase))}</td><td><strong>{formatMoney(Math.max(0, number(purchase.totalAmount) - paidAmount(purchase)))}</strong></td><td>{formatDate(purchase.purchaseDate)}</td><td><div className="catalog-row-actions"><button aria-label={`View ${purchase.purchaseNumber}`} title="Purchase details" onClick={() => void openDetails(purchase)}><Eye size={15} /></button></div></td></tr>)}</tbody></table></div>}
      <div className="catalog-table-footer">Purchase total is separate from cash paid. Paid values are summed from the returned purchase payment records. {summaryStatus} · {filtered.length} shown.</div>
    </Card>

    {purchaseOpen && <CatalogDialog title="Create purchase draft" description="Add supplier, branch and ordered line quantities. Inventory changes only through the later receiving workflow." onClose={() => { if (!saving) { setPurchaseOpen(false); setActionError('') } }} wide><form className="catalog-form" onSubmit={submitPurchase}>
      <div className="catalog-form-grid"><label>Branch <span className="required-mark">*</span><select required value={purchaseForm.branchId} onChange={(event) => setPurchaseForm((current) => ({ ...current, branchId: event.target.value }))}><option value="">Select accessible branch</option>{creationBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label><label>Supplier <span className="required-mark">*</span><select required value={purchaseForm.supplierId} onChange={(event) => setPurchaseForm((current) => ({ ...current, supplierId: event.target.value }))}><option value="">Select active supplier</option>{activeSuppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label><label>Supplier invoice number<input value={purchaseForm.invoiceNumber} onChange={(event) => setPurchaseForm((current) => ({ ...current, invoiceNumber: event.target.value }))} /></label><label>Purchase date<input type="date" value={purchaseForm.purchaseDate} onChange={(event) => setPurchaseForm((current) => ({ ...current, purchaseDate: event.target.value }))} /></label></div>
      <div className="purchase-lines-head"><div><h3>Purchase items</h3><p>Batch and expiry values are stored on the purchase item. Quantities enter inventory only when received.</p></div><Button type="button" variant="outline" size="sm" onClick={() => setPurchaseForm((current) => ({ ...current, items: [...current.items, newLine()] }))}><Plus size={14} /> Add item</Button></div>
      <div className="purchase-lines">{purchaseForm.items.map((line, index) => <div className="purchase-line" key={index}><div className="purchase-line-top"><strong>Line {index + 1}</strong>{purchaseForm.items.length > 1 && <button type="button" className="catalog-remove-line" onClick={() => setPurchaseForm((current) => ({ ...current, items: current.items.filter((_, i) => i !== index) }))}>Remove</button>}</div><div className="catalog-form-grid"><label>Medicine <span className="required-mark">*</span><select required value={line.medicineId} onChange={(event) => patchPurchaseLine(index, { medicineId: event.target.value })}><option value="">Select active medicine</option>{activeMedicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.genericName} · {medicine.strength} · {medicine.sku}</option>)}</select></label><label>Batch number <span className="required-mark">*</span><input required value={line.batchNumber} onChange={(event) => patchPurchaseLine(index, { batchNumber: event.target.value })} /></label><label>Expiry date <span className="required-mark">*</span><input required type="date" min={localDateString()} value={line.expiryDate} onChange={(event) => patchPurchaseLine(index, { expiryDate: event.target.value })} /></label><label>Ordered quantity <span className="required-mark">*</span><input required type="number" min="1" step="1" value={line.quantity} onChange={(event) => patchPurchaseLine(index, { quantity: event.target.value })} /></label><label>Unit cost (ETB) <span className="required-mark">*</span><input required type="number" min="0.01" step="0.01" value={line.unitCost} onChange={(event) => patchPurchaseLine(index, { unitCost: event.target.value })} /></label><label>Selling price (ETB) <span className="field-optional">Optional</span><input type="number" min="0.01" step="0.01" value={line.sellingPrice} onChange={(event) => patchPurchaseLine(index, { sellingPrice: event.target.value })} /></label></div></div>)}</div>
      <div className="catalog-form-grid"><label>Tax amount (ETB)<input type="number" min="0" step="0.01" value={purchaseForm.taxAmount} onChange={(event) => setPurchaseForm((current) => ({ ...current, taxAmount: event.target.value }))} /></label><label>Discount (ETB)<input type="number" min="0" step="0.01" value={purchaseForm.discount} onChange={(event) => setPurchaseForm((current) => ({ ...current, discount: event.target.value }))} /></label></div><label>Notes <span className="field-optional">Optional</span><textarea rows={2} value={purchaseForm.notes} onChange={(event) => setPurchaseForm((current) => ({ ...current, notes: event.target.value }))} /></label><div className="purchase-total-preview"><span>Subtotal <strong>{formatMoney(lineSubtotal)}</strong></span><span>Tax <strong>{formatMoney(purchaseTax)}</strong></span><span>Discount <strong>−{formatMoney(purchaseDiscount)}</strong></span><span>Purchase total <strong>{formatMoney(purchaseTotal)}</strong></span></div>
      {(supplierError || medicineError) && <p className="form-error">Fix supplier or medicine access before creating a purchase.</p>}{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setPurchaseOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving || !canCreate}>Review draft</Button></div>
    </form></CatalogDialog>}
    {reviewOpen && <CatalogDialog title="Review purchase draft" description="This creates a DRAFT purchase only; it does not change inventory or record payment." onClose={() => { if (!saving) setReviewOpen(false) }}><div className="catalog-detail"><div className="catalog-detail-grid"><span><small>Supplier</small><strong>{activeSuppliers.find((item) => item.id === purchaseForm.supplierId)?.name || '—'}</strong></span><span><small>Branch</small><strong>{creationBranches.find((item) => item.id === purchaseForm.branchId)?.name || '—'}</strong></span><span><small>Line items</small><strong>{purchaseForm.items.length}</strong></span><span><small>Purchase total</small><strong>{formatMoney(purchaseTotal)}</strong></span></div><p>Confirm to save this draft purchase. No inventory quantity changes occur until medicine is received.</p>{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setReviewOpen(false)} disabled={saving}>Back to edit</Button><Button onClick={() => void confirmCreate()} disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />} Create draft purchase</Button></div></div></CatalogDialog>}
    {detail && <CatalogDialog title={detail.purchaseNumber} description={`${detail.supplier.name} · ${detail.branch.name} · ${statusLabel(detail.status)}`} onClose={() => { if (!saving) { setDetail(null); setMetaForm(null); setReceiptForm([]); setPaymentForm(null); setConfirmAction(null); setActionError('') } }} wide><div className="catalog-detail">
      <div className="purchase-detail-header"><PurchaseStatusBadge status={detail.status} /><span>Purchase date: {formatDate(detail.purchaseDate)}</span>{detail.invoiceNumber && <span>Invoice: {detail.invoiceNumber}</span>}</div>
      <div className="catalog-detail-grid"><span><small>Supplier</small><strong>{detail.supplier.name}</strong></span><span><small>Branch</small><strong>{detail.branch.name}</strong></span><span><small>Subtotal</small><strong>{formatMoney(detail.subtotal)}</strong></span><span><small>Tax</small><strong>{formatMoney(detail.taxAmount)}</strong></span><span><small>Discount</small><strong>{formatMoney(detail.discount)}</strong></span><span><small>Purchase total</small><strong>{formatMoney(detail.totalAmount)}</strong></span><span><small>Cash paid</small><strong>{formatMoney(paidAmount(detail))}</strong></span><span><small>Outstanding</small><strong>{formatMoney(Math.max(0, number(detail.totalAmount) - paidAmount(detail)))}</strong></span></div>
      <h3>Ordered items</h3><div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th>Ordered</th><th>Received</th><th>Unit cost</th><th>Line total</th></tr></thead><tbody>{detail.items.map((item) => <tr key={item.id}><td>{item.medicine.genericName} · {item.medicine.strength}</td><td>{item.batchNumber}</td><td>{formatDate(item.expiryDate)}</td><td>{item.quantity}</td><td>{item.receivedQuantity}</td><td>{formatMoney(item.unitCost)}</td><td>{formatMoney(number(item.unitCost) * item.quantity)}</td></tr>)}</tbody></table></div>
      <div className="purchase-payment-heading"><h3>Payments recorded</h3><span>{detailPayments.length} record{detailPayments.length === 1 ? '' : 's'}</span></div>{detailPayments.length ? <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount paid</th><th>Notes</th></tr></thead><tbody>{detailPayments.map((payment) => <tr key={payment.id}><td>{formatDateTime(payment.paidAt)}</td><td>{paymentMethodLabel(payment.method)}</td><td>{payment.reference || '—'}</td><td>{formatMoney(payment.amount)}</td><td>{payment.notes || '—'}</td></tr>)}</tbody></table></div> : <p>No supplier payments have been recorded.</p>}
      {detail.notes && <div className="catalog-detail-description"><small>Notes</small><p>{detail.notes}</p></div>}
      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      <div className="purchase-actions">
        {detail.status === 'DRAFT' && <><Button variant="outline" onClick={() => beginEdit(detail)} disabled={saving}>Edit draft details</Button><Button variant="outline" onClick={() => setConfirmAction('order')} disabled={saving}>Mark ordered</Button></>}
        {(detail.status === 'ORDERED' || detail.status === 'PARTIALLY_RECEIVED') && detail.items.some((item) => item.receivedQuantity < item.quantity) && <Button variant="outline" onClick={() => beginReceive(detail)} disabled={saving}><PackageCheck size={15} /> Receive items</Button>}
        {['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(detail.status) && number(detail.totalAmount) > paidAmount(detail) && <Button variant="outline" onClick={beginPayment} disabled={saving}><Wallet size={15} /> Record payment</Button>}
        {cancelAllowed && <Button className="button-danger" onClick={() => setConfirmAction('cancel')} disabled={saving}><XCircle size={15} /> Cancel purchase</Button>}
        <Button variant="outline" onClick={() => setDetail(null)} disabled={saving}>Close</Button>
      </div>
    </div></CatalogDialog>}
    {detail && metaForm && <CatalogDialog title="Edit draft details" description="Only invoice, date, tax, discount and notes are editable after creation." onClose={() => { if (!saving) setMetaForm(null) }}><form className="catalog-form" onSubmit={(event) => void submitMeta(event)}><label>Invoice number<input value={metaForm.invoiceNumber} onChange={(event) => setMetaForm((current) => current && ({ ...current, invoiceNumber: event.target.value }))} /></label><label>Purchase date<input type="date" value={metaForm.purchaseDate} onChange={(event) => setMetaForm((current) => current && ({ ...current, purchaseDate: event.target.value }))} /></label><div className="catalog-form-grid"><label>Tax amount<input type="number" min="0" step="0.01" value={metaForm.taxAmount} onChange={(event) => setMetaForm((current) => current && ({ ...current, taxAmount: event.target.value }))} /></label><label>Discount<input type="number" min="0" step="0.01" value={metaForm.discount} onChange={(event) => setMetaForm((current) => current && ({ ...current, discount: event.target.value }))} /></label></div><label>Notes<textarea rows={3} value={metaForm.notes} onChange={(event) => setMetaForm((current) => current && ({ ...current, notes: event.target.value }))} /></label>{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setMetaForm(null)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>Save draft details</Button></div></form></CatalogDialog>}
    {detail && receiptForm.length > 0 && <CatalogDialog title="Receive purchase items" description="Receipt updates batch and inventory quantities through the backend purchase workflow." onClose={() => { if (!saving) setReceiptForm([]) }} wide><form className="catalog-form" onSubmit={(event) => void submitReceipt(event)}><div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Medicine / batch</th><th>Expiry</th><th>Remaining</th><th>Receive now</th></tr></thead><tbody>{detail.items.filter((item) => item.quantity > item.receivedQuantity).map((item) => { const remaining = item.quantity - item.receivedQuantity; const line = receiptForm.find((row) => row.purchaseItemId === item.id); return <tr key={item.id}><td>{item.medicine.genericName} · {item.medicine.strength}<small className="catalog-secondary">{item.batchNumber}</small></td><td>{formatDate(item.expiryDate)}</td><td>{remaining}</td><td><input className="purchase-receive-input" aria-label={`Receive ${item.medicine.genericName}`} type="number" min="0" max={remaining} step="1" value={line?.quantityToReceive ?? ''} onChange={(event) => setReceiptForm((current) => current.map((row) => row.purchaseItemId === item.id ? { ...row, quantityToReceive: event.target.value } : row))} /></td></tr> })}</tbody></table></div>{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setReceiptForm([])} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />} Confirm receipt</Button></div></form></CatalogDialog>}
    {detail && paymentForm && <CatalogDialog title="Record supplier payment" description={`Outstanding balance: ${formatMoney(Math.max(0, number(detail.totalAmount) - paidAmount(detail)))}. Payments are recorded separately from the purchase total.`} onClose={() => { if (!saving) setPaymentForm(null) }}><form className="catalog-form" onSubmit={(event) => void submitPayment(event)}><label>Amount paid (ETB) <span className="required-mark">*</span><input required type="number" min="0.01" max={Math.max(0, number(detail.totalAmount) - paidAmount(detail))} step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm((current) => current && ({ ...current, amount: event.target.value }))} /></label><label>Payment method <span className="required-mark">*</span><select value={paymentForm.method} onChange={(event) => setPaymentForm((current) => current && ({ ...current, method: event.target.value as PurchasePaymentMethod }))}>{paymentMethods.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}</select></label><label>Reference <span className="field-optional">Optional</span><input value={paymentForm.reference} onChange={(event) => setPaymentForm((current) => current && ({ ...current, reference: event.target.value }))} /></label><label>Notes <span className="field-optional">Optional</span><textarea rows={2} value={paymentForm.notes} onChange={(event) => setPaymentForm((current) => current && ({ ...current, notes: event.target.value }))} /></label>{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setPaymentForm(null)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />} Record payment</Button></div></form></CatalogDialog>}
    {detail && confirmAction && <CatalogDialog title={confirmAction === 'order' ? 'Mark purchase as ordered?' : 'Cancel purchase?'} description={confirmAction === 'order' ? 'This moves the draft into the ordered workflow.' : 'The backend allows cancellation only before receipt and payment.'} onClose={() => { if (!saving) setConfirmAction(null) }}><div className="catalog-detail"><p>{confirmAction === 'order' ? <>Mark <strong>{detail.purchaseNumber}</strong> as ordered?</> : <>Cancel <strong>{detail.purchaseNumber}</strong>? This cannot be undone through this workflow.</>}</p>{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setConfirmAction(null)} disabled={saving}>Go back</Button><Button className={confirmAction === 'cancel' ? 'button-danger' : ''} onClick={() => void performStatusAction()} disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />}{confirmAction === 'order' ? 'Confirm order' : 'Confirm cancellation'}</Button></div></div></CatalogDialog>}
  </div>
}

function PurchaseStatusBadge({ status }: { status: PurchaseStatus }) { return <span className={`purchase-status status-${status.toLowerCase().replaceAll('_', '-')}`}>{statusLabel(status)}</span> }
function statusLabel(status: PurchaseStatus) { return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) }
function number(value: number | string) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0 }
function paidAmount(purchase: Purchase) { return (purchase.payments ?? []).reduce((sum, payment) => sum + number(payment.amount), 0) }
function formatMoney(value: number | string) { return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'ETB', maximumFractionDigits: 2 }).format(number(value)) }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) }
function formatDateTime(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) }
function paymentMethodLabel(value: PurchasePaymentMethod) { return paymentMethods.find((method) => method.value === value)?.label ?? value }
function localDateString() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` }
function purchaseCreationUnavailableMessage(supplierError: string, supplierCount: number, medicineError: string, medicineCount: number, branchState: string, branchCount: number) {
  if (supplierError) return `Supplier choices could not be loaded. ${supplierError}`
  if (supplierCount === 0) return 'No active suppliers are available. Add or reactivate a supplier before creating a purchase.'
  if (medicineError) return `Medicine choices could not be loaded. ${medicineError}`
  if (medicineCount === 0) return 'No active medicines are available in the organization catalog.'
  if (branchState === 'error' || branchState === 'unavailable' || branchCount === 0) return 'No accessible branch is available for purchase creation.'
  return 'Purchase choices are still loading. Please wait and try again.'
}
