import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, CircleCheck, FileCode, FileSignature, Wallet } from 'lucide-react'
import { Site, siteStyle } from '../site'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Ravfia · Lending on Solana' },
      { name: 'description', content: 'Look up Ravfia loans and view or send test SOL with your wallet on Solana Devnet.' },
    ],
    links: [siteStyle],
  }),
  component: Home,
})

function Home() {
  return <Site>
    <section className="rf-hero">
      <div className="rf-wrap rf-hero-grid">
        <div>
          <h1>SOL loan lookup and wallet</h1>
          <p>Check what’s due on a Ravfia loan, or connect your wallet to view and send test SOL on Solana Devnet.</p>
          <div className="rf-actions">
            <Link className="rf-button rf-dark" to="/lending">Look up a loan <ArrowRight size={17} /></Link>
            <Link className="rf-button" to="/solana">Go to wallet <ArrowRight size={17} /></Link>
          </div>
        </div>
        <div className="rf-process" aria-label="How Ravfia loans work">
          <p>How Ravfia loans work</p>
          <ol>
            <li><FileSignature aria-hidden="true" /><span>The lender and borrower agree to the loan terms</span></li>
            <li><Wallet aria-hidden="true" /><span>The lender sends SOL to the borrower</span></li>
            <li><CircleCheck aria-hidden="true" /><span>The borrower repays the lender in SOL</span></li>
          </ol>
        </div>
      </div>
    </section>
    <section className="rf-wrap rf-products" aria-labelledby="rf-product-heading">
      <h2 id="rf-product-heading">Ravfia tools</h2>
      <div className="rf-product-grid">
        <Link to="/lending"><FileSignature aria-hidden="true" /><h3>Loan lookup</h3><p>Enter a loan address to see how much was borrowed, what’s still owed, and when it’s due.</p><ArrowUpRight size={20} /></Link>
        <Link to="/solana"><Wallet aria-hidden="true" /><h3>Solana wallet</h3><p>Check your Devnet balance, see recent transactions, or send test SOL.</p><ArrowUpRight size={20} /></Link>
        <Link to="/developers"><FileCode aria-hidden="true" /><h3>Developers</h3><p>Find the Devnet program address and read the lending program’s source code.</p><ArrowUpRight size={20} /></Link>
      </div>
    </section>
  </Site>
}
