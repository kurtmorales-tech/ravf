import { createFileRoute } from '@tanstack/react-router'
import { Dashboard } from '../banking/dashboard'
import styles from '../styles.css?url'

export const Route = createFileRoute('/solana')({
  head: () => ({ meta: [{ title: 'Solana wallet · Ravfia' }], links: [{ rel: 'stylesheet', href: styles }] }),
  component: Dashboard,
})
