import { createFileRoute } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { Effect } from 'effect'
import { address, isAddress } from '@solana/kit'
import { bankingRuntime, formatSol, readLoan } from '../banking/solana'
import { Site, siteStyle } from '../site'

export const Route = createFileRoute('/lending')({
  head: () => ({ meta: [{ title: 'Loan lookup · Ravfina' }], links: [siteStyle] }),
  validateSearch: (search): { loan?: string } => typeof search.loan === 'string' ? { loan: search.loan.trim() } : {},
  // Match the deployed app: address lookups use the browser's Devnet RPC path.
  ssr: ({ search }) => !(search.status === 'success' && search.value.loan !== undefined),
  loaderDeps: ({ search }) => ({ loan: search.loan }),
  loader: async ({ deps: { loan }, abortController }) => {
    if (loan === undefined) return null
    if (!isAddress(loan)) return { notice: 'Enter a valid Solana address for the loan.' }
    return bankingRuntime.runPromise(
      readLoan(address(loan)).pipe(
        Effect.map(record => record ? {
          principal: formatSol(record.principal),
          totalDue: formatSol(record.totalDue),
          outstanding: formatSol(record.outstanding),
          dueAt: formatDueDate(record.dueAt),
          paid: record.outstanding === 0n,
        } : { notice: 'No Ravfina loan was found at that address on Devnet.' }),
        Effect.catch(error => Effect.succeed({ notice: error.message })),
      ),
      { signal: abortController.signal },
    )
  },
  component: Lending,
})

function formatDueDate(seconds: bigint) {
  const date = new Date(Number(seconds) * 1000)
  return Number.isNaN(date.getTime()) ? `${seconds} seconds since Unix epoch` : date.toISOString().split('T')[0]
}

function Lending() {
  const { loan } = Route.useSearch()
  const result = Route.useLoaderData()
  return <Site>
    <section className="rf-page">
      <div className="rf-wrap">
        <h1>Look up a loan</h1>
        <p>See how much is still owed and when it’s due on a Ravfina loan on Solana Devnet.</p>
      </div>
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-lookup">
      <h2 id="rf-lookup">Find a Ravfina loan</h2>
      <form key={loan ?? ''} className="rf-panel rf-form" method="get" action="/lending">
        <label htmlFor="loan-address">Loan address</label>
        <input id="loan-address" name="loan" defaultValue={loan} required maxLength={44} autoComplete="off" spellCheck={false} aria-describedby="rf-loan-help" />
        <button className="rf-button rf-accent" type="submit">Look up loan <ArrowRight size={17} /></button>
        <p id="rf-loan-help">Enter the address of the loan itself. You can look it up without connecting a wallet.</p>
      </form>
      {result && ('notice' in result
        ? <p className="rf-result rf-notice" role="status">{result.notice}</p>
        : <dl className="rf-panel rf-result rf-record">
          <div className="rf-record-outstanding"><dt>Remaining balance</dt><dd>{result.outstanding} SOL</dd></div>
          <div><dt>Status</dt><dd><span className="rf-record-status" data-paid={result.paid}>{result.paid ? 'Paid in full' : 'Balance due'}</span></dd></div>
          <div><dt>Due date (UTC)</dt><dd>{result.dueAt}</dd></div>
          <div><dt>Amount borrowed</dt><dd>{result.principal} SOL</dd></div>
          <div><dt>Original amount to repay</dt><dd>{result.totalDue} SOL</dd></div>
        </dl>)}
    </section>
  </Site>
}
