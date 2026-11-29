import { useRef } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@once-ui-system/core/components/Button'
import { Brand } from './brand'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Menu } from 'lucide-react'
import styles from './home.css?url'

export const siteStyle = { rel: 'stylesheet', href: styles }

const pages = [
  { to: '/lending', label: 'Loan lookup' },
  { to: '/solana', label: 'Wallet' },
  { to: '/developers', label: 'Developers' },
] as const

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return pages.map(page => <Link key={page.to} to={page.to} onClick={onNavigate}>{page.label}</Link>)
}

export function Site({ children }: { children: ReactNode }) {
  const mobileNav = useRef<HTMLDetailsElement>(null)
  return <div className="rf-site">
    <a className="rf-skip" href="#main">Skip to content</a>
    <header className="rf-header">
      <div className="rf-wrap rf-nav">
        <Brand />
        <nav className="rf-desktop-nav" aria-label="Main navigation"><Navigation /></nav>
        <Button className="rf-button rf-accent rf-desktop-cta" href="/solana" weight="default">
          <span>Go to wallet</span><ArrowRight size={16} aria-hidden="true" />
        </Button>
        <details className="rf-mobile-nav" ref={mobileNav} onKeyDown={event => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.currentTarget.open = false
            event.currentTarget.querySelector('summary')?.focus()
          }
        }}>
          <summary aria-label="Navigation menu"><Menu size={24} aria-hidden="true" /></summary>
          <nav aria-label="Mobile navigation"><Navigation onNavigate={() => {
            if (mobileNav.current) mobileNav.current.open = false
          }} /></nav>
        </details>
      </div>
    </header>
    <main id="main" tabIndex={-1}>{children}</main>
    <footer className="rf-footer">
      <div className="rf-wrap">
        <Brand />
        <nav aria-label="Footer navigation"><Navigation /></nav>
        <p>Solana Devnet (test network)</p>
      </div>
    </footer>
  </div>
}
