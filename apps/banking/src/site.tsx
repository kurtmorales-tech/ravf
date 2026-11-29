import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Menu } from 'lucide-react'
import styles from './home.css?url'

export const siteStyle = { rel: 'stylesheet', href: styles }

const pages = [
  { to: '/lending', label: 'Lending' },
  { to: '/solana', label: 'Wallet' },
  { to: '/developers', label: 'Developers' },
] as const

function Navigation() {
  return pages.map(page => <Link key={page.to} to={page.to}>{page.label}</Link>)
}

export function Site({ children }: { children: ReactNode }) {
  return <div className="rf-site">
    <a className="rf-skip" href="#main">Skip to content</a>
    <header className="rf-header">
      <div className="rf-wrap rf-nav">
        <Link className="rf-brand" to="/" aria-label="Ravfia home">
          <img src="/ravfia.jpeg" alt="" width="39" height="39" /> Ravfia
        </Link>
        <nav className="rf-desktop-nav" aria-label="Main navigation"><Navigation /></nav>
        <Link className="rf-button rf-accent rf-desktop-cta" to="/solana">Open wallet <ArrowRight size={16} /></Link>
        <details className="rf-mobile-nav">
          <summary aria-label="Open navigation"><Menu size={24} /></summary>
          <nav aria-label="Mobile navigation"><Navigation /></nav>
        </details>
      </div>
    </header>
    <main id="main">{children}</main>
    <footer className="rf-footer">
      <div className="rf-wrap">
        <Link className="rf-brand" to="/" aria-label="Ravfia home">Ravfia</Link>
        <nav aria-label="Footer navigation"><Navigation /></nav>
        <p>Solana Devnet</p>
      </div>
    </footer>
  </div>
}
