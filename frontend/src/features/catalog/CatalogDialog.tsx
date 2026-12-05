import type { ReactNode } from 'react'
import { X } from 'lucide-react'

export function CatalogDialog({ title, description, onClose, children, wide = false }: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className={`catalog-modal ${wide ? 'catalog-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="catalog-dialog-title">
      <header className="catalog-modal-header"><div><h2 id="catalog-dialog-title">{title}</h2>{description && <p>{description}</p>}</div><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></header>
      {children}
    </section>
  </div>
}
