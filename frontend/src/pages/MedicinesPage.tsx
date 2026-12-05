import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowDownWideNarrow, Check, ChevronDown, Eye, FlaskConical, LoaderCircle, Plus, RefreshCw, Search, ShieldAlert, Pencil, Ban } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { CatalogDialog } from '../features/catalog/CatalogDialog'
import { createMedicine, deactivateMedicine, getCatalogError, getMedicine, listCategories, listMedicines, updateMedicine, type Medicine, type MedicineCategory, type MedicineInput } from '../features/catalog/catalog-api'

type MedicineForm = {
  sku: string; barcode: string; genericName: string; brandName: string; strength: string; dosageForm: string
  manufacturer: string; description: string; price: string; costPrice: string; packSize: string; storageConditions: string
  categoryId: string; prescriptionRequired: boolean; isActive: boolean
}

const emptyForm: MedicineForm = { sku: '', barcode: '', genericName: '', brandName: '', strength: '', dosageForm: '', manufacturer: '', description: '', price: '', costPrice: '', packSize: '', storageConditions: '', categoryId: '', prescriptionRequired: false, isActive: true }

export function MedicinesPage() {
  const { activeOrganization } = useOrganizationContext()
  const [catalogData, setCatalogData] = useState<{ organizationId: string; medicines: Medicine[]; categories: MedicineCategory[] } | null>(null)
  const medicines = useMemo(() => catalogData?.organizationId === activeOrganization.id ? catalogData.medicines : [], [activeOrganization.id, catalogData])
  const categories = useMemo(() => catalogData?.organizationId === activeOrganization.id ? catalogData.categories : [], [activeOrganization.id, catalogData])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [prescriptionFilter, setPrescriptionFilter] = useState('all')
  const [editing, setEditing] = useState<Medicine | null | undefined>(undefined)
  const [viewing, setViewing] = useState<Medicine | null>(null)
  const [deactivating, setDeactivating] = useState<Medicine | null>(null)
  const [form, setForm] = useState<MedicineForm>(emptyForm)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async (organizationId: string) => {
    setLoading(true)
    setLoadError('')
    setCategoryError('')
    const [medicineResult, categoryResult] = await Promise.allSettled([listMedicines(), listCategories()])
    if (medicineResult.status === 'rejected') setLoadError(getCatalogError(medicineResult.reason))
    if (categoryResult.status === 'rejected') setCategoryError(getCatalogError(categoryResult.reason))
    setCatalogData({
      organizationId,
      medicines: medicineResult.status === 'fulfilled' ? medicineResult.value : [],
      categories: categoryResult.status === 'fulfilled' ? categoryResult.value : [],
    })
    setLoading(false)
  }, [])

  useEffect(() => { void Promise.resolve().then(() => load(activeOrganization.id)) }, [load, activeOrganization.id])
  useEffect(() => { void Promise.resolve().then(() => setNotice('')) }, [activeOrganization.id])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return medicines.filter((medicine) => {
      const matchesQuery = !normalized || [medicine.sku, medicine.barcode, medicine.genericName, medicine.brandName, medicine.strength, medicine.manufacturer]
        .some((value) => value?.toLowerCase().includes(normalized))
      return matchesQuery
        && (categoryFilter === 'all' || medicine.categoryId === categoryFilter)
        && (statusFilter === 'all' || (statusFilter === 'active' ? medicine.isActive : !medicine.isActive))
        && (prescriptionFilter === 'all' || (prescriptionFilter === 'required' ? medicine.prescriptionRequired : !medicine.prescriptionRequired))
    })
  }, [medicines, query, categoryFilter, statusFilter, prescriptionFilter])

  function startCreate() {
    setNotice('')
    setActionError('')
    setForm({ ...emptyForm, categoryId: categories[0]?.id ?? '' })
    setEditing(null)
  }

  function startEdit(medicine: Medicine) {
    setNotice('')
    setActionError('')
    setForm({
      sku: medicine.sku, barcode: medicine.barcode ?? '', genericName: medicine.genericName, brandName: medicine.brandName,
      strength: medicine.strength, dosageForm: medicine.dosageForm, manufacturer: medicine.manufacturer ?? '',
      description: medicine.description ?? '', price: String(medicine.price), costPrice: medicine.costPrice == null ? '' : String(medicine.costPrice),
      packSize: medicine.packSize ?? '', storageConditions: medicine.storageConditions ?? '', categoryId: medicine.categoryId,
      prescriptionRequired: medicine.prescriptionRequired, isActive: medicine.isActive,
    })
    setEditing(medicine)
  }

  function buildInput(): MedicineInput | null {
    const requiredFields: Array<[keyof MedicineForm, string]> = [
      ['sku', 'SKU'], ['genericName', 'Generic name'], ['brandName', 'Brand name'], ['strength', 'Strength'], ['dosageForm', 'Dosage form'],
    ]
    for (const [key, label] of requiredFields) {
      const value = String(form[key]).trim()
      const minimum = key === 'sku' ? 3 : key === 'strength' || key === 'dosageForm' ? 1 : 2
      if (value.length < minimum) { setActionError(`${label} must be at least ${minimum} character${minimum > 1 ? 's' : ''}.`); return null }
    }
    const price = Number(form.price)
    if (!form.price || !Number.isFinite(price) || price <= 0) { setActionError('Selling price must be greater than zero.'); return null }
    const costPrice = form.costPrice.trim() ? Number(form.costPrice) : null
    if (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) { setActionError('Purchase cost must be zero or greater.'); return null }
    if (!form.categoryId || !categories.some((category) => category.id === form.categoryId)) { setActionError('Choose a category returned by the active organization.'); return null }
    return {
      sku: form.sku.trim(), barcode: form.barcode.trim() || null, genericName: form.genericName.trim(), brandName: form.brandName.trim(),
      strength: form.strength.trim(), dosageForm: form.dosageForm.trim(), manufacturer: form.manufacturer.trim(), description: form.description.trim(),
      price, costPrice, packSize: form.packSize.trim(), storageConditions: form.storageConditions.trim(),
      prescriptionRequired: form.prescriptionRequired, isActive: form.isActive, categoryId: form.categoryId,
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setActionError('')
    const input = buildInput()
    if (!input) return
    setSaving(true)
    try {
      if (editing) await updateMedicine(editing.id, input)
      else await createMedicine(input)
      setNotice(editing ? `${input.genericName} was updated.` : `${input.genericName} was created.`)
      setEditing(undefined)
      await load(activeOrganization.id)
    } catch (error) {
      setActionError(getCatalogError(error))
    } finally {
      setSaving(false)
    }
  }

  async function openDetails(medicine: Medicine) {
    setActionError('')
    try { setViewing(await getMedicine(medicine.id)) }
    catch (error) { setActionError(getCatalogError(error)) }
  }

  async function confirmDeactivate() {
    if (!deactivating) return
    setSaving(true)
    setActionError('')
    try {
      await deactivateMedicine(deactivating.id)
      setNotice(`${deactivating.genericName} was deactivated.`)
      setDeactivating(null)
      await load(activeOrganization.id)
    } catch (error) {
      setActionError(getCatalogError(error))
    } finally { setSaving(false) }
  }

  return <div className="catalog-page">
    <div className="catalog-heading"><div><span className="eyebrow">ORGANIZATION CATALOG</span><h1>Medicines</h1><p>Manage the product catalog for <strong>{activeOrganization.name}</strong>. Medicine records are shared across its branches.</p></div><Button onClick={startCreate} disabled={categories.length === 0}><Plus size={16} /> New medicine</Button></div>
    {(loadError || categoryError || actionError || notice) && <div className={`catalog-alert ${loadError || categoryError || actionError ? 'catalog-alert-error' : 'catalog-alert-success'}`} role={loadError || categoryError || actionError ? 'alert' : 'status'}>{loadError || categoryError || actionError ? <AlertCircle size={16} /> : <Check size={16} />}<span>{loadError || categoryError || actionError || notice}</span>{(loadError || categoryError || actionError) && <button type="button" onClick={() => { if (loadError || categoryError) void load(activeOrganization.id); setActionError('') }}>Dismiss / retry</button>}</div>}
    {categoryError && !loadError && <div className="catalog-alert catalog-alert-warning"><ShieldAlert size={16} /><span>Category choices are unavailable. Medicine creation is disabled until categories can be loaded.</span></div>}
    <div className="catalog-stats"><Card className="catalog-stat-card"><span className="catalog-stat-icon"><FlaskConical size={17} /></span><span><small>Total medicines</small><strong>{loading ? '—' : medicines.length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-green"><Check size={17} /></span><span><small>Active medicines</small><strong>{loading ? '—' : medicines.filter((medicine) => medicine.isActive).length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-amber"><ShieldAlert size={17} /></span><span><small>Prescription required</small><strong>{loading ? '—' : medicines.filter((medicine) => medicine.prescriptionRequired).length}</strong></span></Card></div>
    <Card className="catalog-table-card">
      <div className="catalog-table-toolbar catalog-medicine-toolbar"><div><h2>Medicine directory</h2><p>Search and filters apply to the records loaded from the API.</p></div><label className="catalog-search"><Search size={15} /><input aria-label="Search medicines" placeholder="SKU, medicine or brand" value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>/</kbd></label></div>
      <div className="catalog-filters"><label><ArrowDownWideNarrow size={15} /><span className="sr-only">Category</span><select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select><ChevronDown size={13} /></label><label><span className="sr-only">Status</span><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select><ChevronDown size={13} /></label><label><span className="sr-only">Prescription</span><select aria-label="Filter by prescription requirement" value={prescriptionFilter} onChange={(event) => setPrescriptionFilter(event.target.value)}><option value="all">All medicines</option><option value="required">Prescription required</option><option value="not-required">No prescription required</option></select><ChevronDown size={13} /></label></div>
      {loading ? <div className="catalog-loading"><LoaderCircle className="spin" size={20} /> Loading medicines…</div> : loadError ? <div className="catalog-empty"><AlertCircle size={22} /><strong>Medicines could not be loaded</strong><span>{loadError}</span><Button variant="outline" size="sm" onClick={() => void load(activeOrganization.id)}><RefreshCw size={14} /> Try again</Button></div> : filtered.length === 0 ? <div className="catalog-empty"><FlaskConical size={24} /><strong>{query || categoryFilter !== 'all' || statusFilter !== 'all' || prescriptionFilter !== 'all' ? 'No matching medicines' : 'No medicines yet'}</strong><span>{medicines.length ? 'Adjust your search or filters.' : 'Create the first medicine record for this organization.'}</span>{!medicines.length && !categoryError && <Button variant="outline" size="sm" onClick={startCreate}><Plus size={14} /> Create medicine</Button>}</div> : <div className="catalog-table-wrap"><table className="catalog-table medicine-table"><thead><tr><th>Medicine</th><th>SKU / Barcode</th><th>Category</th><th>Dosage</th><th>Purchase cost</th><th>Selling price</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map((medicine) => <tr key={medicine.id}><td><div className="catalog-name-cell"><span className="catalog-row-icon"><FlaskConical size={16} /></span><span><strong>{medicine.genericName}</strong><small>{medicine.brandName} · {medicine.strength}</small></span></div></td><td><strong className="catalog-sku">{medicine.sku}</strong><small className="catalog-secondary">{medicine.barcode || 'No barcode'}</small></td><td>{medicine.category?.name ?? categories.find((category) => category.id === medicine.categoryId)?.name ?? 'Uncategorized'}</td><td>{medicine.dosageForm}{medicine.packSize ? ` · ${medicine.packSize}` : ''}</td><td>{formatMoney(medicine.costPrice)}</td><td><strong>{formatMoney(medicine.price)}</strong></td><td><span className={`catalog-status ${medicine.isActive ? 'is-active' : 'is-inactive'}`}><i />{medicine.isActive ? 'Active' : 'Inactive'}</span>{medicine.prescriptionRequired && <small className="catalog-secondary">Rx required</small>}</td><td><div className="catalog-row-actions"><button aria-label={`View ${medicine.genericName}`} title="View details" onClick={() => void openDetails(medicine)}><Eye size={15} /></button><button aria-label={`Edit ${medicine.genericName}`} title="Edit" onClick={() => startEdit(medicine)}><Pencil size={15} /></button>{medicine.isActive && <button aria-label={`Deactivate ${medicine.genericName}`} title="Deactivate" onClick={() => { setActionError(''); setDeactivating(medicine) }}><Ban size={15} /></button>}</div></td></tr>)}</tbody></table></div>}
      {!loading && !loadError && medicines.length > 0 && <div className="catalog-table-footer">Showing {filtered.length} of {medicines.length} medicines</div>}
    </Card>

    {editing !== undefined && <CatalogDialog title={editing ? 'Edit medicine' : 'Add medicine'} description={`Catalog details for ${activeOrganization.name}.`} onClose={() => { if (!saving) setEditing(undefined) }} wide>
      <form className="catalog-form medicine-form" onSubmit={(event) => void submit(event)}>
        <div className="catalog-form-section"><h3>Product identity</h3><div className="catalog-form-grid"><label>SKU <span className="required-mark">*</span><input autoFocus required minLength={3} value={form.sku} onChange={(event) => setForm((current) => ({ ...current, sku: event.target.value }))} placeholder="e.g. AMX-500-CAP" /></label><label>Barcode <span className="field-optional">Optional</span><input value={form.barcode} onChange={(event) => setForm((current) => ({ ...current, barcode: event.target.value }))} /></label><label>Generic name <span className="required-mark">*</span><input required minLength={2} value={form.genericName} onChange={(event) => setForm((current) => ({ ...current, genericName: event.target.value }))} /></label><label>Brand name <span className="required-mark">*</span><input required minLength={2} value={form.brandName} onChange={(event) => setForm((current) => ({ ...current, brandName: event.target.value }))} /></label><label>Strength <span className="required-mark">*</span><input required value={form.strength} onChange={(event) => setForm((current) => ({ ...current, strength: event.target.value }))} placeholder="e.g. 500 mg" /></label><label>Dosage form <span className="required-mark">*</span><input required value={form.dosageForm} onChange={(event) => setForm((current) => ({ ...current, dosageForm: event.target.value }))} placeholder="e.g. Capsule" /></label><label>Category <span className="required-mark">*</span><select required value={form.categoryId} onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))}><option value="" disabled>Select a category</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label><label>Manufacturer <span className="field-optional">Optional</span><input value={form.manufacturer} onChange={(event) => setForm((current) => ({ ...current, manufacturer: event.target.value }))} /></label></div></div>
        <div className="catalog-form-section"><h3>Pricing and handling</h3><div className="catalog-form-grid"><label>Selling price (ETB) <span className="required-mark">*</span><input required type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))} /></label><label>Purchase cost (ETB) <span className="field-optional">Optional</span><input type="number" min="0" step="0.01" value={form.costPrice} onChange={(event) => setForm((current) => ({ ...current, costPrice: event.target.value }))} /></label><label>Pack size <span className="field-optional">Optional</span><input value={form.packSize} onChange={(event) => setForm((current) => ({ ...current, packSize: event.target.value }))} placeholder="e.g. 20 tablets" /></label><label>Storage conditions <span className="field-optional">Optional</span><input value={form.storageConditions} onChange={(event) => setForm((current) => ({ ...current, storageConditions: event.target.value }))} placeholder="e.g. Store below 25°C" /></label></div><label>Description <span className="field-optional">Optional</span><textarea rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label></div>
        <div className="catalog-checkboxes"><label><input type="checkbox" checked={form.prescriptionRequired} onChange={(event) => setForm((current) => ({ ...current, prescriptionRequired: event.target.checked }))} /><span><strong>Prescription required</strong><small>Flag this medicine as prescription-only.</small></span></label>{editing && <label><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} /><span><strong>Active</strong><small>Inactive products are retained for history.</small></span></label>}</div>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        <div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setEditing(undefined)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving || categories.length === 0}>{saving && <LoaderCircle className="spin" size={15} />}{editing ? 'Save medicine' : 'Create medicine'}</Button></div>
      </form>
    </CatalogDialog>}

    {viewing && <CatalogDialog title={viewing.genericName} description={`${viewing.brandName} · ${viewing.strength}`} onClose={() => setViewing(null)} wide>
      <div className="catalog-detail"><div className="catalog-detail-grid"><span><small>SKU</small><strong>{viewing.sku}</strong></span><span><small>Category</small><strong>{viewing.category?.name ?? '—'}</strong></span><span><small>Dosage form</small><strong>{viewing.dosageForm}</strong></span><span><small>Barcode</small><strong>{viewing.barcode || '—'}</strong></span><span><small>Selling price</small><strong>{formatMoney(viewing.price)}</strong></span><span><small>Purchase cost</small><strong>{formatMoney(viewing.costPrice)}</strong></span><span><small>Manufacturer</small><strong>{viewing.manufacturer || '—'}</strong></span><span><small>Pack size</small><strong>{viewing.packSize || '—'}</strong></span><span><small>Prescription</small><strong>{viewing.prescriptionRequired ? 'Required' : 'Not required'}</strong></span><span><small>Status</small><strong>{viewing.isActive ? 'Active' : 'Inactive'}</strong></span><span><small>Storage conditions</small><strong>{viewing.storageConditions || '—'}</strong></span></div><div className="catalog-detail-description"><small>Description</small><p>{viewing.description || 'No description provided.'}</p></div><div className="catalog-form-actions"><Button variant="outline" onClick={() => setViewing(null)}>Close</Button><Button onClick={() => { const medicine = viewing; setViewing(null); startEdit(medicine) }}><Pencil size={14} /> Edit medicine</Button></div></div>
    </CatalogDialog>}

    {deactivating && <CatalogDialog title="Deactivate medicine?" description="The record will be retained for transaction history." onClose={() => { if (!saving) setDeactivating(null) }}><div className="catalog-detail"><p>Deactivate <strong>{deactivating.genericName} · {deactivating.strength}</strong> ({deactivating.sku})? This uses the backend’s soft-delete operation.</p>{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setDeactivating(null)} disabled={saving}>Cancel</Button><Button className="button-danger" onClick={() => void confirmDeactivate()} disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />} Deactivate</Button></div></div></CatalogDialog>}
  </div>
}

function formatMoney(value: Medicine['price'] | Medicine['costPrice']) {
  if (value === null || value === undefined || value === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? new Intl.NumberFormat(undefined, { style: 'currency', currency: 'ETB', maximumFractionDigits: 2 }).format(amount) : '—'
}
