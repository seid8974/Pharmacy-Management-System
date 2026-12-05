import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowUpRight, Check, FolderOpen, LoaderCircle, Plus, RefreshCw, Search, Tags, Trash2, Pencil, Eye } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { CatalogDialog } from '../features/catalog/CatalogDialog'
import { createCategory, deleteCategory, getCatalogError, getCategory, listCategories, updateCategory, type MedicineCategory } from '../features/catalog/catalog-api'

type CategoryForm = { name: string; description: string }

export function MedicineCategoriesPage() {
  const { activeOrganization } = useOrganizationContext()
  const [categoryData, setCategoryData] = useState<{ organizationId: string; items: MedicineCategory[] } | null>(null)
  const categories = useMemo(() => categoryData?.organizationId === activeOrganization.id ? categoryData.items : [], [activeOrganization.id, categoryData])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<MedicineCategory | null | undefined>(undefined)
  const [viewing, setViewing] = useState<MedicineCategory | null>(null)
  const [deleting, setDeleting] = useState<MedicineCategory | null>(null)
  const [form, setForm] = useState<CategoryForm>({ name: '', description: '' })

  const load = useCallback(async (organizationId: string) => {
    setLoading(true)
    setLoadError('')
    try {
      setCategoryData({ organizationId, items: await listCategories() })
    } catch (error) {
      setLoadError(getCatalogError(error))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void Promise.resolve().then(() => load(activeOrganization.id)) }, [load, activeOrganization.id])
  useEffect(() => { void Promise.resolve().then(() => setNotice('')) }, [activeOrganization.id])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return categories.filter((category) => !normalized || category.name.toLowerCase().includes(normalized) || category.description?.toLowerCase().includes(normalized))
  }, [categories, query])

  function startCreate() {
    setNotice('')
    setActionError('')
    setForm({ name: '', description: '' })
    setEditing(null)
  }

  function startEdit(category: MedicineCategory) {
    setNotice('')
    setActionError('')
    setForm({ name: category.name, description: category.description ?? '' })
    setEditing(category)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = form.name.trim()
    if (name.length < 3 || name.length > 100) {
      setActionError('Category name must be between 3 and 100 characters.')
      return
    }
    setSaving(true)
    setActionError('')
    try {
      const input = {
        name,
        ...(editing || form.description.trim() ? { description: form.description.trim() } : {}),
      }
      if (editing) await updateCategory(editing.id, input)
      else await createCategory(input)
      setNotice(editing ? `${name} was updated.` : `${name} was created.`)
      setEditing(undefined)
      await load(activeOrganization.id)
    } catch (error) {
      setActionError(getCatalogError(error))
    } finally {
      setSaving(false)
    }
  }

  async function openDetails(category: MedicineCategory) {
    setActionError('')
    try {
      setViewing(await getCategory(category.id))
    } catch (error) {
      setActionError(getCatalogError(error))
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setSaving(true)
    setActionError('')
    try {
      await deleteCategory(deleting.id)
      setNotice(`${deleting.name} was deleted.`)
      setDeleting(null)
      await load(activeOrganization.id)
    } catch (error) {
      setActionError(getCatalogError(error))
    } finally {
      setSaving(false)
    }
  }

  return <div className="catalog-page">
    <div className="catalog-heading"><div><span className="eyebrow">ORGANIZATION CATALOG</span><h1>Medicine categories</h1><p>Organize the medicine catalog for <strong>{activeOrganization.name}</strong>.</p></div><Button onClick={startCreate}><Plus size={16} /> New category</Button></div>
    {(loadError || notice || actionError) && <div className={`catalog-alert ${loadError || actionError ? 'catalog-alert-error' : 'catalog-alert-success'}`} role={loadError || actionError ? 'alert' : 'status'}>{loadError || actionError ? <AlertCircle size={16} /> : <Check size={16} />}<span>{loadError || actionError || notice}</span>{(loadError || actionError) && <button type="button" onClick={() => { if (loadError) void load(activeOrganization.id); setActionError('') }}>Dismiss / retry</button>}</div>}
    <div className="catalog-stats"><Card className="catalog-stat-card"><span className="catalog-stat-icon"><Tags size={17} /></span><span><small>Total categories</small><strong>{loading ? '—' : categories.length}</strong></span><ArrowUpRight size={15} className="catalog-stat-trend" /></Card><Card className="catalog-stat-card"><span className="catalog-stat-icon catalog-stat-icon-green"><FolderOpen size={17} /></span><span><small>Medicines assigned</small><strong>{loading ? '—' : categories.reduce((total, category) => total + (category._count?.medicines ?? 0), 0)}</strong></span><span className="catalog-stat-caption">Across all categories</span></Card></div>
    <Card className="catalog-table-card">
      <div className="catalog-table-toolbar"><div><h2>Category directory</h2><p>Categories are shared across the active organization’s branches.</p></div><label className="catalog-search"><Search size={15} /><input aria-label="Search categories" placeholder="Search categories" value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>/</kbd></label></div>
      {loading ? <div className="catalog-loading"><LoaderCircle className="spin" size={20} /> Loading categories…</div> : loadError ? <div className="catalog-empty"><AlertCircle size={22} /><strong>Categories could not be loaded</strong><span>{loadError}</span><Button variant="outline" size="sm" onClick={() => void load(activeOrganization.id)}><RefreshCw size={14} /> Try again</Button></div> : filtered.length === 0 ? <div className="catalog-empty"><FolderOpen size={24} /><strong>{query ? 'No matching categories' : 'No categories yet'}</strong><span>{query ? 'Try a different search.' : 'Create a category to organize medicines for this organization.'}</span>{!query && <Button variant="outline" size="sm" onClick={startCreate}><Plus size={14} /> Create category</Button>}</div> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Category</th><th>Description</th><th>Medicines</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map((category) => <tr key={category.id}><td><div className="catalog-name-cell"><span className="catalog-row-icon"><Tags size={16} /></span><span><strong>{category.name}</strong><small>{category.id}</small></span></div></td><td className="catalog-description">{category.description || '—'}</td><td><span className="catalog-count">{category._count?.medicines ?? 0}</span></td><td>{formatDate(category.createdAt)}</td><td><div className="catalog-row-actions"><button aria-label={`View ${category.name}`} title="View details" onClick={() => void openDetails(category)}><Eye size={15} /></button><button aria-label={`Edit ${category.name}`} title="Edit" onClick={() => startEdit(category)}><Pencil size={15} /></button><button aria-label={`Delete ${category.name}`} title="Delete" onClick={() => { setActionError(''); setDeleting(category) }}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div>}
      {!loading && !loadError && categories.length > 0 && <div className="catalog-table-footer">Showing {filtered.length} of {categories.length} categories</div>}
    </Card>

    {editing !== undefined && <CatalogDialog title={editing ? 'Edit category' : 'Create category'} description={`This category belongs to ${activeOrganization.name}.`} onClose={() => { if (!saving) setEditing(undefined) }}>
      <form className="catalog-form" onSubmit={(event) => void submit(event)}>
        <label>Category name <span className="required-mark">*</span><input autoFocus required minLength={3} maxLength={100} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Antibiotics" /></label>
        <label>Description <span className="field-optional">Optional</span><textarea rows={4} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="A short description for this category" /></label>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        <div className="catalog-form-actions"><Button type="button" variant="outline" onClick={() => setEditing(undefined)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />}{editing ? 'Save changes' : 'Create category'}</Button></div>
      </form>
    </CatalogDialog>}

    {viewing && <CatalogDialog title={viewing.name} description="Category details" onClose={() => setViewing(null)}>
      <div className="catalog-detail"><div className="catalog-detail-grid"><span><small>Description</small><strong>{viewing.description || 'No description'}</strong></span><span><small>Medicines</small><strong>{viewing.medicines?.length ?? viewing._count?.medicines ?? 0}</strong></span><span><small>Created</small><strong>{formatDate(viewing.createdAt)}</strong></span></div><h3>Assigned medicines</h3>{viewing.medicines?.length ? <ul>{viewing.medicines.map((medicine) => <li key={medicine.id}><strong>{medicine.genericName}</strong><span>{medicine.brandName} · {medicine.strength} · {medicine.sku}</span></li>)}</ul> : <p>No medicines are assigned to this category.</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setViewing(null)}>Close</Button><Button onClick={() => { const category = viewing; setViewing(null); startEdit(category) }}><Pencil size={14} /> Edit category</Button></div></div>
    </CatalogDialog>}

    {deleting && <CatalogDialog title="Delete category?" description="This action cannot be undone." onClose={() => { if (!saving) setDeleting(null) }}>
      <div className="catalog-detail"><p>Delete <strong>{deleting.name}</strong>? A category with assigned medicines cannot be deleted.</p>{(deleting._count?.medicines ?? 0) > 0 && <p className="catalog-inline-warning">This category currently has {deleting._count?.medicines} assigned medicines.</p>}{actionError && <p className="form-error" role="alert">{actionError}</p>}<div className="catalog-form-actions"><Button variant="outline" onClick={() => setDeleting(null)} disabled={saving}>Cancel</Button><Button className="button-danger" onClick={() => void confirmDelete()} disabled={saving || (deleting._count?.medicines ?? 0) > 0}>{saving && <LoaderCircle className="spin" size={15} />} Delete category</Button></div></div>
    </CatalogDialog>}
  </div>
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}
