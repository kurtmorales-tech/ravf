import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { ArrowUpRight, Code2, FileText, LayoutDashboard, PanelLeft, ShieldCheck, Wallet, X } from 'lucide-react'
import styles from './home.css?url'

export const siteStyle = { rel: 'stylesheet', href: styles }

const sidebarPreference = 'ravfia:compact-sidebar'

const pages = [
  { to: '/', label: 'Overview', Icon: LayoutDashboard },
  { to: '/lending', label: 'Loan lookup', Icon: FileText },
  { to: '/solana', label: 'Wallet', Icon: Wallet },
  { to: '/developers', label: 'Developers', Icon: Code2 },
] as const

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return <>
    <Link className="rf-brand" to="/" aria-label="Ravfina home" onClick={onNavigate}>
      <span className="rf-brand-mark"><img src="/ravfia-mark.png" alt="" width="26" height="26" /></span>
      <span>Ravfina<small>Lending workspace</small></span>
    </Link>
    <nav className="rf-sidebar-nav" aria-label="Main navigation">
      <p>Workspace</p>
      {pages.map(({ to, label, Icon }) => <Link key={to} to={to} activeOptions={{ exact: true, includeSearch: false }} title={label} onClick={onNavigate}>
        <Icon size={17} aria-hidden="true" /><span>{label}</span>
      </Link>)}
    </nav>
    <div className="rf-sidebar-bottom">
      <div className="rf-network-note"><ShieldCheck size={17} aria-hidden="true" /><div><span>Solana Devnet</span><p>Test SOL only</p></div></div>
      <a href="https://github.com/kurtmorales-tech/ravf" aria-label="Ravfina source on GitHub" title="Ravfina source on GitHub">
        <ArrowUpRight size={16} aria-hidden="true" /><span>Source on GitHub</span>
      </a>
    </div>
  </>
}

export function Site({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const pathname = useLocation({ select: location => location.pathname })
  const label = pages.find(page => page.to === pathname)?.label ?? 'Workspace'
  const [compact, setCompact] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawer = useRef<HTMLDialogElement>(null)
  const collapseToggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    try { setCompact(window.sessionStorage.getItem(sidebarPreference) === 'true') } catch { /* storage may be blocked */ }
    const compactViewport = window.matchMedia('(max-width: 760px)')
    const closeOnDesktop = () => {
      if (compactViewport.matches || !drawer.current?.open) return
      drawer.current.close()
      collapseToggle.current?.focus()
    }
    compactViewport.addEventListener('change', closeOnDesktop)
    return () => compactViewport.removeEventListener('change', closeOnDesktop)
  }, [])

  function toggleCompact() {
    const next = !compact
    setCompact(next)
    try { window.sessionStorage.setItem(sidebarPreference, String(next)) } catch { /* keep the in-page state */ }
  }

  return <div className="rf-site" data-compact={compact}>
    <a className="rf-skip" href="#main">Skip to content</a>
    <aside className="rf-sidebar" id="rf-sidebar"><Sidebar /></aside>
    <div className="rf-stage">
      <header className="rf-toolbar">
        <button className="rf-icon rf-collapse" type="button" ref={collapseToggle} aria-controls="rf-sidebar" aria-pressed={compact}
          aria-label="Compact sidebar" onClick={toggleCompact}><PanelLeft size={18} aria-hidden="true" /></button>
        <button className="rf-icon rf-menu" type="button" aria-controls="rf-drawer" aria-expanded={drawerOpen}
          aria-label="Open navigation" onClick={() => { drawer.current?.showModal(); setDrawerOpen(true) }}><PanelLeft size={18} aria-hidden="true" /></button>
        <div className="rf-crumb"><span>Ravfina</span><span aria-hidden="true">/</span><span className="rf-crumb-label">{label}</span></div>
        <div className="rf-toolbar-actions">
          <span className="rf-network" title="Solana Devnet"><i aria-hidden="true" />Devnet</span>
          {action}
        </div>
      </header>
      <main className="rf-main" id="main" tabIndex={-1}>{children}</main>
    </div>
    <dialog className="rf-drawer" id="rf-drawer" ref={drawer} aria-label="Workspace navigation"
      onClose={() => setDrawerOpen(false)} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
      <div className="rf-drawer-content">
        <button className="rf-icon rf-drawer-close" type="button" aria-label="Close navigation" autoFocus
          onClick={() => drawer.current?.close()}><X size={18} aria-hidden="true" /></button>
        <Sidebar onNavigate={() => drawer.current?.close()} />
      </div>
    </dialog>
  </div>
}
