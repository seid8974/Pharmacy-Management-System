import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Activity, ArrowDownUp, Bell, Boxes, Building2, ChevronDown,
  ChevronRight, ClipboardList, FileText, FlaskConical, LayoutDashboard,
  Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings,
  ShieldCheck, Sun, Tags, Truck, Users, X, type LucideIcon,
} from 'lucide-react'
import { useTheme } from '../hooks/use-theme'
import { useOrganizationContext } from '../hooks/use-organization-context'
import { usePermissions } from '../hooks/use-permissions'
import { authClient } from '../lib/auth-client'
import { Button } from './ui/button'

type NavigationItem = { label: string; path: string; icon: LucideIcon; permissions?: string[]; roles?: string[] }
const navigation: Array<{ label: string; items: NavigationItem[] }> = [
  { label: 'Overview', items: [{ label: 'Dashboard', path: '/', icon: LayoutDashboard }] },
  { label: 'PHARMACY OPERATIONS', items: [
    { label: 'Medicines', path: '/medicines', icon: FlaskConical, permissions: ['VIEW_MEDICINES'] },
    { label: 'Categories', path: '/medicine-categories', icon: Tags, permissions: ['VIEW_MEDICINES'] },
    { label: 'Inventory', path: '/inventory', icon: Boxes, permissions: ['VIEW_INVENTORY'] },
    { label: 'Stock adjustments', path: '/stock-adjustments', icon: ArrowDownUp, permissions: ['VIEW_INVENTORY'] },
    { label: 'Stock movements', path: '/stock-movements', icon: Activity, permissions: ['VIEW_INVENTORY'] },
    { label: 'Stock transfers', path: '/stock-transfers', icon: Truck, permissions: ['VIEW_INVENTORY'] },
    { label: 'Suppliers', path: '/suppliers', icon: Truck, permissions: ['VIEW_PURCHASES'] },
    { label: 'Purchases', path: '/purchases', icon: FileText, permissions: ['VIEW_PURCHASES'] },
  ] },
  { label: 'ORGANIZATION', items: [
    { label: 'Branches', path: '/branches', icon: Building2, roles: ['HQ_ADMIN', 'BRANCH_MANAGER'] },
    { label: 'Team & access', path: '/team', icon: Users, permissions: ['MANAGE_USERS', 'MANAGE_ROLES'] },
    { label: 'Reports', path: '/reports', icon: ClipboardList, permissions: ['VIEW_REPORTS'] },
  ] },
]

const titles: Record<string, string> = {
  '/': 'Dashboard', '/medicines': 'Medicines', '/medicine-categories': 'Medicine Categories',
  '/branches': 'Branches', '/inventory': 'Inventory', '/stock-adjustments': 'Stock Adjustments',
  '/stock-movements': 'Stock Movements', '/stock-transfers': 'Stock Transfers',
  '/suppliers': 'Suppliers', '/purchases': 'Purchases',
  '/team': 'Team & access', '/reports': 'Reports',
}

export function AppShell() {
  const { theme, toggleTheme } = useTheme()
  const {
    organizations, activeOrganization, selectOrganization, organizationBusy, organizationError,
    branches, branchLoadState, branchError, activeBranchName, activeBranchId, canSelectAllBranches, selectBranch,
  } = useOrganizationContext()
  const { data: session } = authClient.useSession()
  const { status: permissionStatus, hasAnyPermission, roles } = usePermissions()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [branchOpen, setBranchOpen] = useState(false)
  const [organizationOpen, setOrganizationOpen] = useState(false)
  const location = useLocation()
  const pageTitle = titles[location.pathname] ?? 'Dashboard'

  return (
    <div className={`app-layout ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">Rx</div>
          {!collapsed && <div className="brand-copy"><strong>Pharmacy</strong><span>MANAGEMENT SUITE</span></div>}
          <button className="mobile-close icon-button" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>
        <div className="organization-switcher-wrap">
          <button className="workspace-switcher" onClick={() => setOrganizationOpen((open) => !open)} aria-expanded={organizationOpen}>
            <span className="workspace-icon"><Building2 size={17} /></span>
            {!collapsed && <><span className="workspace-name"><strong>{activeOrganization.name}</strong><small>Pharmacy organization</small></span><ChevronDown size={15} className="muted-icon" /></>}
          </button>
          {organizationOpen && <div className="popover organization-menu"><span className="popover-label">YOUR ORGANIZATIONS</span>{organizations.map((organization) => <button key={organization.id} disabled={organizationBusy} className={organization.id === activeOrganization.id ? 'selected' : ''} onClick={() => { setOrganizationOpen(false); void selectOrganization(organization.id) }}><Building2 size={15} /><span>{organization.name}</span>{organization.id === activeOrganization.id && <b>✓</b>}</button>)}{organizationError && <span className="popover-error">{organizationError}</span>}</div>}
        </div>
        {!collapsed && <div className="sidebar-label">WORKSPACE</div>}
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((group) => {
            const visibleItems = permissionStatus === 'ready' ? group.items.filter((item) => {
              const permissionAllowed = !item.permissions || hasAnyPermission(...item.permissions)
              const roleAllowed = !item.roles || [roles?.primary, ...(roles?.additional ?? [])].some((role) => item.roles!.includes(role ?? ''))
              return permissionAllowed && roleAllowed
            }) : group.label === 'Overview' ? group.items : []
            return visibleItems.length > 0 && <div className="nav-group" key={group.label}>
            {group.label !== 'Overview' && !collapsed && <div className="sidebar-label group-label">{group.label}</div>}
            {visibleItems.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} title={collapsed ? label : undefined} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Stock transfers' && !collapsed && <span className="nav-count">3</span>}
            </NavLink>)}
          </div>
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><ShieldCheck size={17} /></span>{!collapsed && <div><strong>Secure workspace</strong><small>Organization data is isolated</small></div>}</div>
          <button className="nav-link settings-link" title={collapsed ? 'Settings' : undefined}><Settings size={18} /><span>Settings</span></button>
          <div className="sidebar-footer">
            <span className="avatar avatar-small">AM</span>
            {!collapsed && <div className="user-mini"><strong>{session?.user.name ?? 'Staff member'}</strong><small>Signed-in account</small></div>}
            {!collapsed && <button aria-label="Collapse sidebar" className="icon-button collapse-button" onClick={() => setCollapsed(true)}><PanelLeftClose size={17} /></button>}
          </div>
          {collapsed && <button aria-label="Expand sidebar" className="icon-button expand-button" onClick={() => setCollapsed(false)}><PanelLeftOpen size={18} /></button>}
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
            <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{pageTitle}</strong></div>
          </div>
          <div className="topbar-actions">
            <button className="search-trigger" aria-label="Search"><Search size={16} /><span>Search</span><kbd>⌘ K</kbd></button>
            <div className="branch-picker-wrap">
              <button className="branch-picker" disabled={branchLoadState !== 'ready' || branches.length === 0} onClick={() => setBranchOpen((open) => !open)} aria-expanded={branchOpen} title={branchError || undefined}><Building2 size={16} /><span>{activeBranchName}</span>{branchLoadState === 'ready' && branches.length > 1 && <ChevronDown size={14} />}</button>
              {branchOpen && branchLoadState === 'ready' && <div className="popover branch-menu"><span className="popover-label">BRANCHES AVAILABLE TO YOU</span>{canSelectAllBranches && <button onClick={() => { selectBranch('all'); setBranchOpen(false) }} className={activeBranchName === 'All branches' ? 'selected' : ''}>All branches{activeBranchName === 'All branches' && <span>✓</span>}</button>}{branches.map((branch) => <button key={branch.id} onClick={() => { selectBranch(branch.id); setBranchOpen(false) }} className={branch.id === activeBranchId ? 'selected' : ''}>{branch.name}{branch.id === activeBranchId && <span>✓</span>}</button>)}</div>}
            </div>
            <span className="topbar-divider" />
            <Button variant="ghost" size="icon" className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</Button>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button>
            <div className="profile-wrap">
              <button className="profile-button" onClick={() => setProfileOpen((open) => !open)}><span className="avatar">{getInitials(session?.user.name)}</span><span className="profile-copy"><strong>{session?.user.name ?? 'Staff member'}</strong><small>Signed-in account</small></span><ChevronDown size={14} /></button>
              {profileOpen && <div className="popover profile-menu"><div className="profile-menu-head"><span className="avatar">{getInitials(session?.user.name)}</span><div><strong>{session?.user.name ?? 'Staff member'}</strong><small>{session?.user.email}</small></div></div><button onClick={() => { void authClient.signOut(); setProfileOpen(false) }}>Sign out</button></div>}
            </div>
          </div>
        </header>
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer"><span>Pharmacy Management Suite</span><span><span className="status-dot" /> {activeOrganization.name} · Demo dashboard</span></footer>
      </div>
    </div>
  )
}

function getInitials(name?: string | null) {
  if (!name?.trim()) return 'ST'
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
}
