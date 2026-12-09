import { createFileRoute, Link } from '@tanstack/react-router'
import styles from '../prelaunch.css?url'

const docs = 'https://github.com/kurtmorales-tech/ravf/tree/main/docs/wiki'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Ravfina — Pre-launch' },
      { name: 'description', content: 'Ravfina is building programmable lending on Solana. Public lending is not open yet.' },
    ],
    links: [{ rel: 'stylesheet', href: styles }],
  }),
  component: PublicHome,
})

function PublicHome() {
  return <div className="rf-public">
    <a className="rf-public-skip" href="#public-main">Skip to content</a>
    <header className="rf-public-header">
      <a className="rf-public-brand" href="/" aria-current="page">
        <img src="/ravfia-mark.png" width="32" height="32" alt="" /> Ravfina
      </a>
      <nav aria-label="Public navigation">
        <a href={docs}>Documentation</a>
        <Link to="/app">Devnet workspace</Link>
      </nav>
    </header>
    <main id="public-main" tabIndex={-1}>
      <section className="rf-public-hero" aria-labelledby="public-title">
        <p className="rf-public-status">Pre-launch</p>
        <h1 id="public-title">Loan terms both sides can verify.</h1>
        <p>Ravfina is building programmable lending on Solana. If you already work with a lender, the goal is to give you a shared record of what you agreed, when payment is due, and what remains outstanding.</p>
        <a className="rf-public-action" href={docs}>Learn how Ravfina works <span aria-hidden="true">↗</span></a>
      </section>
      <section className="rf-public-status-grid" aria-label="Product availability">
        <div>
          <h2>Public lending is not open yet.</h2>
          <p>Ravfina is not accepting public funding or loan applications. The separate devnet workspace is for development and does not handle real funds.</p>
        </div>
        <div>
          <h2>RVCN status</h2>
          <p>Ravfina has not published a verified Solana SPL mint address here. Do not rely on a ticker or third-party listing to identify RVCN.</p>
        </div>
      </section>
    </main>
    <footer className="rf-public-footer"><span>Ravfina</span><a href={docs}>Project documentation</a></footer>
  </div>
}
