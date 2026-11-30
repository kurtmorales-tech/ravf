import { useRef } from 'react'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Menu } from 'lucide-react'
import styles from './home.css?url'

export const siteStyle = { rel: 'stylesheet', href: styles }

const pages = [
  { to: '/solana', label: 'Wallet' },
  { to: '/tokens', label: 'RVCN & RFCN' },
  { to: '/lending', label: 'Loans' },
  { to: '/developers', label: 'Documentation' },
] as const

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return pages.map(page => <Link key={page.to} to={page.to} onClick={onNavigate}>{page.label}</Link>)
}

export function Brand({ className }: { className: string }) {
  return <Link className={className} to="/" aria-label="Ravfia home">
    <img src="/ravfia-mark.png" alt="" width="35" height="35" />
    <span>Ravfia</span>
  </Link>
}

export function Site({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null)

  return <div className="rf-site">
    <a className="rf-skip" href="#main">Skip to content</a>
    <header className="rf-header">
      <div className="rf-wrap rf-nav">
        <Brand className="rf-brand" />
        <nav className="rf-desktop-nav" aria-label="Main navigation"><Navigation /></nav>
        <Link className="rf-button rf-accent rf-desktop-cta" to="/solana">Go to wallet <ArrowRight size={16} aria-hidden="true" /></Link>
        <details className="rf-mobile-nav" ref={menu}>
          <summary aria-label="Main menu"><Menu size={24} aria-hidden="true" /></summary>
          <nav aria-label="Mobile navigation"><Navigation onNavigate={() => { if (menu.current) menu.current.open = false }} /></nav>
        </details>
      </div>
    </header>
    <main id="main" tabIndex={-1}>{children}</main>
    <footer className="rf-footer">
      <div className="rf-wrap">
        <Brand className="rf-brand" />
        <nav aria-label="Footer navigation"><Navigation /></nav>
        <p>Wallet & loans: Devnet · Token checks: Mainnet</p>
      </div>
    </footer>
  </div>
}
