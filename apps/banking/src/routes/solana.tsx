import { createFileRoute } from '@tanstack/react-router'
import { Dashboard } from '../banking/dashboard'
import { siteStyle } from '../site'
import styles from '../styles.css?url'

export const Route = createFileRoute('/solana')({
  head: () => ({ meta: [{ title: 'Solana wallet · Ravfina' }], links: [siteStyle, { rel: 'stylesheet', href: styles }] }),
  component: Dashboard,
})
