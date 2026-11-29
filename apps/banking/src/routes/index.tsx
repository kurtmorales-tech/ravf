import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, CircleCheck, FileCode, FileSignature, Wallet } from 'lucide-react'
import { Button } from '@once-ui-system/core/components/Button'
import { Site, siteStyle } from '../site'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Ravfia · Lending on Solana' },
      { name: 'description', content: 'Look up a loan balance or view your wallet activity on the Solana test network.' },
    ],
    links: [siteStyle],
  }),
  component: Home,
})

function Home() {
  return <Site>
    <section className="rf-hero">
      <div className="rf-wrap rf-hero-grid">
        <div className="rf-enter">
          <span className="rf-network-label">Solana Devnet · Test network</span>
          <h1>Track your<br />Ravfia loan</h1>
          <p>Check your loan terms, due date, and how much you still owe. Connect a wallet separately to view your balance and transactions.</p>
          <div className="rf-actions">
            <Button className="rf-button rf-dark" href="/lending" weight="default">
              <span>Look up a loan</span><ArrowRight size={17} aria-hidden="true" />
            </Button>
            <Button className="rf-button" href="/solana" weight="default" variant="secondary">
              <span>Open wallet</span><ArrowRight size={17} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="rf-process rf-enter" aria-label="How a loan works">
          <p>How a loan works</p>
          <ol>
            <li><FileSignature aria-hidden="true" /><span>Agree on the loan terms</span></li>
            <li><Wallet aria-hidden="true" /><span>The lender sends SOL</span></li>
            <li><CircleCheck aria-hidden="true" /><span>The borrower pays it back</span></li>
          </ol>
        </div>
      </div>
    </section>
    <section className="rf-wrap rf-products" aria-labelledby="rf-product-heading">
      <h2 id="rf-product-heading">Lending and wallet tools</h2>
      <div className="rf-product-grid">
        <Link to="/lending"><FileSignature aria-hidden="true" /><h3>Loan lookup</h3><p>Enter a loan address to see the terms, due date, and amount owed.</p><ArrowUpRight size={20} /></Link>
        <Link to="/solana"><Wallet aria-hidden="true" /><h3>Solana wallet</h3><p>View your balance, see recent transactions, or send SOL on the test network.</p><ArrowUpRight size={20} /></Link>
        <Link to="/developers"><FileCode aria-hidden="true" /><h3>Developers</h3><p>View the program address and source code.</p><ArrowUpRight size={20} /></Link>
      </div>
    </section>
  </Site>
}
