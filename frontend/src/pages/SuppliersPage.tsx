import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, Check, Eye, LoaderCircle, Pencil, Plus, RefreshCw, Search, Tags, Truck, Ban } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { CatalogDialog } from '../features/catalog/CatalogDialog'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { createSupplier, deactivateSupplier, getPurchaseError, getSupplier, listSuppliers, updateSupplier, type Supplier, type SupplierInput } from '../features/purchases/purchases-api'

type SupplierForm = { name: string; contactPerson: string; email: string; phone: string; address: string; taxNumber: string; licenseNumber: string; paymentTerms: string; notes: string; isActive: boolean }
const emptyForm: SupplierForm = { name: '', contactPerson: '', email: '', phone: '', address: '', taxNumber: '', licenseNumber: '', paymentTerms: '', notes: '', isActive: true }

export function SuppliersPage() {
  const { activeOrganization } = useOrganizationContext()
  const [snapshot, setSnapshot] = useState<{ organizationId: string; suppliers: Supplier[] } | null>(null)
  const suppliers = useMemo(() => snapshot?.organizationId === activeOrganization.id ? snapshot.suppliers : [], [activeOrganization.id, snapshot])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('active')
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined)
  const [detail, setDetail] = useState<Supplier | null>(null)
  const [deactivating, setDeactivating] = useState<Supplier | null>(null)
  const [form, setForm] = useState<SupplierForm>(emptyForm)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async (organizationId: string) => {
    setLoading(true); setError('')
    try { setSnapshot({ organizationId, suppliers: await listSuppliers() }) }
    catch (cause) { setError(getPurchaseError(cause)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void Promise.resolve().then(() => load(activeOrganization.id)) }, [activeOrganization.id, load])
  useEffect(() => { void Promise.resolve().then(() => { setNotice(''); setActionError(''); setEditing(undefined); setDetail(null); setDeactivating(null) }) }, [activeOrganization.id])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return suppliers.filter((supplier) => (status === 'all' || supplier.isActive === (status === 'active'))
      && (!needle || [supplier.name, supplier.contactPerson, supplier.email, supplier.phone, supplier.taxNumber, supplier.licenseNumber].some((value) => value?.toLowerCase().includes(needle))))
  }, [query, status, suppliers])

  function beginCreate() { setNotice(''); setActionError(''); setForm(emptyForm); setEditing(null) }
  function beginEdit(supplier: Supplier) {
    setNotice(''); setActionError('')
    setForm({ name: supplier.name, contactPerson: supplier.contactPerson ?? '', email: supplier.email ?? '', phone: supplier.phone ?? '', address: supplier.address ?? '', taxNumber: supplier.taxNumber ?? '', licenseNumber: supplier.licenseNumber ?? '', paymentTerms: supplier.paymentTerms ?? '', notes: supplier.notes ?? '', isActive: supplier.isActive })
    setEditing(supplier)
  }
  function toInput(): SupplierInput | null {
    const name = form.name.trim()
    if (name.length < 3 || name.length > 100) { setActionError('Supplier name must be between 3 and 100 characters.'); return null }
    const email = form.email.trim()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setActionError('Enter a valid supplier email address.'); return null }
    return { name, contactPerson: form.contactPerson.trim() || null, email: email || null, phone: form.phone.trim() || null, address: form.address.trim() || null, taxNumber: form.taxNumber.trim() || null, licenseNumber: form.licenseNumber.trim() || null, paymentTerms: form.paymentTerms.trim() || null, notes: form.notes.trim() || null, ...(editing ? { isActive: form.isActive } : {}) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setActionError('')
    const input = toInput(); if (!input) return
    setSaving(true)
    try {
      const supplier = editing ? await updateSupplier(editing.id, input) : await createSupplier(input)
      setNotice(`${supplier.name} was ${editing ? 'updated' : 'created'}.`); setEditing(undefined)
      await load(activeOrganization.id)
    } catch (cause) { setActionError(getPurchaseError(cause)) }
    finally { setSaving(false) }
  }
  async function openDetails(supplier: Supplier) {
    setActionError('')
    try { setDetail(await getSupplier(supplier.id)) }
    catch (cause) { setActionError(getPurchaseError(cause)) }
  }
  async function confirmDeactivate() {
    if (!deactivating) return
    setSaving(true); setActionError('')
    try {
      const supplier = await deactivateSupplier(deactivating.id)
      setNotice(`${supplier.name} was deactivated.`); setDeactivating(null); await load(activeOrganization.id)
    } catch (cause) { setActionError(getPurchaseError(cause)) }
    finally { setSaving(false) }
  }

  return <div className="catalog-page">
    <div className="catalog-heading"><div><span className="eyebrow">PROCUREMENT</span><h1>Suppliers</h1><p>Manage suppliers for <strong>{activeOrganization.name}</strong>.</p></div><Button onClick={beginCreate}><Plus size={16} /> Add supplier</Button></div>
    {(error || actionError || notice) && <div className={`catalog-alert ${error || actionError ? 'catalog-alert-error' : 'catalog-alert-success'}`} role={error || actionError ? 'alert' : 'status'}>{error || actionError ? <AlertCircle size={16} /> : <Check size={16} />}<span>{error || actionError || notice}</span>{(error || actionError) && <button onClick={() => { if (error) void load(activeOrganization.id); setActionError('') }}>Dismiss / retry</button>}</div>}
    <div className="catalog-stats"><Card className="catalog-stat-card"><span className="catalog-stat-icon"><Truck size={17} /></span><span><small>Suppliers in organization</small><strong>{loading ? '—' : suppliers.length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-green"><Check size={17} /></span><span><small>Active suppliers</small><strong>{loading ? '—' : suppliers.filter((item) => item.isActive).length}</strong></span></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-amber"><Tags size={17} /></span><span><small>Recorded purchases</small><strong>{loading ? '—' : suppliers.reduce((total, item) => total + (item._count?.purchases ?? 0), 0)}</strong></span></Card></div>
    <Card className="catalog-table-card">
      <div className="catalog-table-toolbar"><div><h2>Supplier directory</h2><p>Supplier records are scoped by the active organization on the server.</p></div><label className="catalog-search"><Search size={15} /><input aria-label="Search suppliers" placeholder="Supplier, contact or phone" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      <div className="catalog-filters"><label><span className="sr-only">Filter by supplier status</span><select aria-label="Filter by supplier status" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}><option value="active">Active suppliers</option><option value="inactive">Inactive suppliers</option><option value="all">All suppliers</option></select></label></div>
      {loading ? <div className="catalog-loading"><LoaderCircle className="spin" size={20} /> Loading suppliers…</div> : error ? <div className="catalog-empty"><AlertCircle size={22} /><strong>Suppliers could not be loaded</strong><span>{error}</span><Button variant="outline" size="sm" onClick={() => void load(activeOrganization.id)}><RefreshCw size={14} /> Try again</Button></div> : filtered.length === 0 ? <div className="catalog-empty"><Truck size={24} /><strong>{suppliers.length ? 'No matching suppliers' : 'No suppliers found'}</strong><span>{suppliers.length ? 'Adjust your search or status filter.' : 'Create a supplier record for this organization.'}</span>{!suppliers.length && <Button variant="outline" size="sm" onClick={beginCreate}><Plus size={14} /> Add supplier</Button>}</div> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Supplier</th><th>Contact</th><th>Phone / Email</th><th>Purchases</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map((supplier) => <tr key={supplier.id}><td><div className="catalog-name-cell"><span className="catalog-row-icon"><Truck size={16} /></span><span><strong>{supplier.name}</strong><small>{supplier.taxNumber ? `Tax no. ${supplier.taxNumber}` : supplier.licenseNumber ? `License ${supplier.licenseNumber}` : supplier.paymentTerms || 'Supplier'}</small></span></div></td><td>{supplier.contactPerson || '—'}</td><td><span>{supplier.phone || '—'}</span><small className="catalog-secondary">{supplier.email || 'No email'}</small></td><td><span className="catalog-count">{supplier._count?.purchases ?? 0}</span></td><td><span className={`catalog-status ${supplier.isActive ? '' : 'is-inactive'}`}><i />{supplier.isActive ? 'Active' : 'Inactive'}</span></td><td><div className="catalog-row-actions"><button aria-label={`View ${supplier.name}`} title="View details" onClick={() => void openDetails(supplier)}><Eye size={15} /></button><button aria-label={`Edit ${supplier.name}`} title="Edit supplier" onClick={() => beginEdit(supplier)}><Pencil size={15} /></button>{supplier.isActive && <button aria-label={`Deactivate ${supplier.name}`} title="Deactivate supplier" onClick={() => { setNotice(''); setDeactivating(supplier) }}><Ban size={15} /></button>}</div></td></tr>)}</tbody></table></div>}
      <div className="catalog-table-footer">Supplier deactivation is a soft deactivation; purchase history is retained.</div>
    </Card>

    {editing !== undefined && <CatalogDialog title={editing ? 'Edit supplier' : 'Add supplier'} description={`Supplier record for ${activeOrganization.name}.`} onClose={() => { if (!saving) setEditing(undefined) }} wide><form className="catalog-form" onSubmit={(event) => void submit(event)}><div className="catalog-form-grid"><label>Supplier name <span className="required-mark">*</span><input required minLength={3} maxLength={100} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} autoFocus /></label><label>Contact person<input value={form.contactPerson} onChange={(event) => setForm((current) => ({ ...current, contactPerson: event.target.value }))} /></label><label>Email<input type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></label><label>Phone<input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} /></label><label>Tax number<input value={form.taxNumber} onChange={(event) => setForm((current) => ({ ...current, taxNumber: event.target.value }))} /></label><label>License number<input value={form.licenseNumber} onChange={(event) => setForm((current) => ({ ...current, licenseNumber: event.target.value }))} /></label><label>Payment terms<input value={form.paymentTerms} onChange={(event) => setForm((current) => ({ ...current, paymentTerms: event.target.value }))} placeholder="e.g. Net 30" /></label><label>Address<input value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} /></label></div><label>Notes <span className="field-optional">Optional</span><textarea rows={3} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} /></label>{editing && <div className="catalog-checkboxes"><label><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} /><span><strong>Active supplier</strong><small>Inactive suppliers remain in purchase history and can be reactivated here.</small></span></label></div>}{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setEditing(undefined)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />}{editing ? 'Save supplier' : 'Create supplier'}</Button></div></form></CatalogDialog>}
    {detail && <CatalogDialog title={detail.name} description="Supplier details" onClose={() => setDetail(null)}><div className="catalog-detail"><div className="catalog-detail-grid"><span><small>Contact person</small><strong>{detail.contactPerson || '—'}</strong></span><span><small>Status</small><strong>{detail.isActive ? 'Active' : 'Inactive'}</strong></span><span><small>Email</small><strong>{detail.email || '—'}</strong></span><span><small>Phone</small><strong>{detail.phone || '—'}</strong></span><span><small>Tax number</small><strong>{detail.taxNumber || '—'}</strong></span><span><small>License number</small><strong>{detail.licenseNumber || '—'}</strong></span><span><small>Payment terms</small><strong>{detail.paymentTerms || '—'}</strong></span><span><small>Purchases</small><strong>{detail._count?.purchases ?? 0}</strong></span><span><small>Address</small><strong>{detail.address || '—'}</strong></span></div><div className="catalog-detail-description"><small>Notes</small><p>{detail.notes || 'No notes recorded.'}</p></div><div className="catalog-form-actions"><Button variant="outline" onClick={() => setDetail(null)}>Close</Button></div></div></CatalogDialog>}
    {deactivating && <CatalogDialog title="Deactivate supplier?" description="The supplier will be marked inactive. Existing purchase history will remain available." onClose={() => { if (!saving) setDeactivating(null) }}><div className="catalog-detail"><p>Deactivate <strong>{deactivating.name}</strong> for {activeOrganization.name}?</p>{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setDeactivating(null)} disabled={saving}>Keep active</Button><Button className="button-danger" onClick={() => void confirmDeactivate()} disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />} Deactivate supplier</Button></div></div></CatalogDialog>}
  </div>
}
