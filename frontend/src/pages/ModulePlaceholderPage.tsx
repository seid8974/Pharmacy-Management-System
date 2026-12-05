import { ArrowLeft, ArrowRight, CircleDashed, Construction } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

const moduleInfo: Record<string, { description: string; available: string }> = {
  '/medicines': { description: 'Manage the pharmacy medicine catalog, product details, and active listings.', available: 'Medicine catalog and search' },
  '/medicine-categories': { description: 'Organize medicines into categories for clear catalog management.', available: 'Category listing and management' },
  '/branches': { description: 'Manage the branch locations available to your active pharmacy organization.', available: 'Branch directory and details' },
  '/inventory': { description: 'Monitor on-hand stock, batch expiry, and inventory health by branch.', available: 'Branch inventory and low stock' },
  '/stock-adjustments': { description: 'Record and review approved inventory corrections with traceable reasons.', available: 'Adjustment history and entry' },
  '/stock-movements': { description: 'Review the history of inventory movements across your branches.', available: 'Movement history and filters' },
  '/stock-transfers': { description: 'Track stock transfer requests between branches in your active organization.', available: 'Transfer status and workflow' },
  '/team': { description: 'Manage organization access for administrators, managers, pharmacists, and cashiers.', available: 'Staff directory and role assignments' },
  '/reports': { description: 'Review sales, purchase, profit, and inventory performance.', available: 'Reports and trend views' },
}

export function ModulePlaceholderPage() {
  const { pathname } = useLocation()
  const info = moduleInfo[pathname] ?? moduleInfo['/inventory']
  return <div className="module-page">
    <div className="module-breadcrumb"><Link to="/"><ArrowLeft size={14} /> Dashboard</Link><span>/</span><strong>{pathname.slice(1).replaceAll('-', ' ')}</strong></div>
    <div className="module-content">
      <div className="module-icon"><Construction size={23} /></div>
      <span className="eyebrow">PHASE 2 MODULE</span>
      <h1>Coming into focus</h1>
      <p>{info.description}</p>
      <div className="module-scope"><span className="scope-icon"><CircleDashed size={17} /></span><div><small>PLANNED FOUNDATION</small><strong>{info.available}</strong></div><span className="scope-arrow"><ArrowRight size={16} /></span></div>
      <Link className="module-back" to="/">Return to dashboard <ArrowRight size={15} /></Link>
    </div>
  </div>
}
