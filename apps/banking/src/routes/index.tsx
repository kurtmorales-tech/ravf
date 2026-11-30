import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, BookOpen, Coins, FileSearch, Globe2, ShieldCheck, Wallet } from 'lucide-react'
import { Site, siteStyle } from '../site'
import landingStyles from '../landing.css?url'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Ravfia · Your assets. A clearer view.' },
      { name: 'description', content: 'Explore RVCN and RFCN token records, connect a Solana Devnet wallet, and look up Ravfia loans. Clear networks, verifiable information, and control in your wallet.' },
    ],
    links: [siteStyle, { rel: 'stylesheet', href: landingStyles }],
  }),
  component: Home,
})

function Home() {
  return <Site>
    <div className="rf-landing">
      <section className="rf-wrap rf-landing-hero" aria-labelledby="rf-landing-title">
        <div className="rf-landing-intro">
          <p className="rf-eyebrow"><span aria-hidden="true" /> A clearer view of your assets</p>
          <h1 id="rf-landing-title">Your money.<br />Your perspective.</h1>
          <p className="rf-hero-description">Meet Ravfia. One place to explore RVCN and RFCN, try your Solana wallet, and understand your loan records.</p>
          <div className="rf-hero-actions">
            <Link className="rf-button rf-dark" to="/solana">Open Devnet wallet <ArrowRight size={18} aria-hidden="true" /></Link>
            <Link className="rf-hero-secondary" to="/tokens">Explore the tokens <ArrowUpRight size={18} aria-hidden="true" /></Link>
          </div>
          <p className="rf-hero-note"><ShieldCheck size={17} aria-hidden="true" /> You approve transactions in your own wallet.</p>
        </div>
        <div className="rf-landing-visual" aria-label="Ravfia brings RVCN and RFCN into one view">
          <div className="rf-visual-top"><span>THE RAVFIA ECOSYSTEM</span><Globe2 size={18} aria-hidden="true" /></div>
          <div className="rf-orbit-art" aria-hidden="true">
            <div className="rf-orbit rf-orbit-outer" />
            <div className="rf-orbit rf-orbit-inner" />
            <div className="rf-orbit-core"><img src="/ravfia-mark.png" alt="" width="160" height="160" /></div>
            <span className="rf-token-orbit rf-token-rv">RVCN <span>01</span></span>
            <span className="rf-token-orbit rf-token-rf">RFCN <span>02</span></span>
          </div>
          <div className="rf-visual-bottom"><p>Two tokens.<br />One clear view.</p><ArrowUpRight size={32} strokeWidth={1.25} aria-hidden="true" /></div>
        </div>
      </section>

      <div className="rf-network-strip">
        <div className="rf-wrap"><p><span className="rf-network-label">Devnet</span> Practice with test SOL in your wallet and loan tools.</p><p><span className="rf-network-label">Mainnet</span> View token records without signing a transaction.</p></div>
      </div>

      <section className="rf-wrap rf-landing-tools" aria-labelledby="rf-tools-title">
        <div className="rf-section-heading"><div><p className="rf-eyebrow">A place for every next step</p><h2 id="rf-tools-title">Less guesswork.<br />More understanding.</h2></div><p>Start with what you need. Every tool tells you which network you’re using and what the data means.</p></div>
        <div className="rf-tool-grid">
          <Link className="rf-tool-card" to="/solana"><div className="rf-tool-top"><Wallet size={24} strokeWidth={1.5} aria-hidden="true" /><span>DEVNET</span></div><h3>Your wallet, connected.</h3><p>View your balance, review recent activity, and send test SOL with a compatible browser wallet.</p><span className="rf-tool-link">Open wallet <ArrowUpRight size={19} aria-hidden="true" /></span></Link>
          <Link className="rf-tool-card rf-tool-card-accent" to="/tokens"><div className="rf-tool-top"><Coins size={24} strokeWidth={1.5} aria-hidden="true" /><span>MAINNET · READ ONLY</span></div><h3>Know your tokens.</h3><p>Check RVCN and RFCN records, understand who can create or freeze tokens, and inspect the source.</p><span className="rf-tool-link">Explore RVCN & RFCN <ArrowUpRight size={19} aria-hidden="true" /></span></Link>
          <Link className="rf-tool-card" to="/lending"><div className="rf-tool-top"><FileSearch size={24} strokeWidth={1.5} aria-hidden="true" /><span>DEVNET</span></div><h3>A clear loan record.</h3><p>Look up a loan address to see its terms, due date, and recorded balance directly from Solana.</p><span className="rf-tool-link">Look up a loan <ArrowUpRight size={19} aria-hidden="true" /></span></Link>
        </div>
      </section>

      <section className="rf-landing-lookup" aria-labelledby="rf-lookup-title">
        <div className="rf-wrap rf-lookup-grid"><div><p className="rf-eyebrow">Follow the record</p><h2 id="rf-lookup-title">Have a loan address?<br />Start here.</h2><p>No wallet connection needed. Read the current loan record on Solana Devnet.</p></div><form className="rf-landing-search" method="get" action="/lending" aria-label="Loan lookup"><label htmlFor="home-loan">Solana Devnet loan address</label><input id="home-loan" name="loan" required minLength={32} maxLength={44} autoComplete="off" spellCheck={false} placeholder="Paste your loan address" aria-describedby="home-loan-help" /><p id="home-loan-help">Use the loan account address, rather than a wallet address.</p><button className="rf-button rf-accent" type="submit">Look up loan <ArrowRight size={18} aria-hidden="true" /></button></form></div>
      </section>

      <section className="rf-wrap rf-landing-learn" aria-labelledby="rf-learn-title"><div className="rf-learn-icon"><BookOpen size={28} strokeWidth={1.4} aria-hidden="true" /></div><div><p className="rf-eyebrow">Understand before you act</p><h2 id="rf-learn-title">Clear answers. Open documentation.</h2><p>Get started, learn what token permissions mean, and find the program addresses behind the platform.</p></div><Link className="rf-button" to="/developers">Read the docs <ArrowUpRight size={18} aria-hidden="true" /></Link></section>
    </div>
  </Site>
}
