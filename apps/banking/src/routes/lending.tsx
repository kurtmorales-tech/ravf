import { createFileRoute } from '@tanstack/react-router'
import { Button } from '@once-ui-system/core/components/Button'
import { ArrowRight } from 'lucide-react'
import { Effect } from 'effect'
import { address, isAddress } from '@solana/kit'
import { bankingRuntime, formatSol, readLoan } from '../banking/solana'
import { Site, siteStyle } from '../site'

export const Route = createFileRoute('/lending')({
  head: () => ({ meta: [{ title: 'Loan lookup · Ravfia' }], links: [siteStyle] }),
  validateSearch: (search): { loan?: string } => typeof search.loan === 'string' ? { loan: search.loan.trim() } : {},
  loaderDeps: ({ search }) => ({ loan: search.loan }),
  loader: async ({ deps: { loan }, abortController }) => {
    if (loan === undefined) return null
    if (!isAddress(loan)) return { notice: 'Check the loan address and try again.' }
    return bankingRuntime.runPromise(
      readLoan(address(loan)).pipe(
        Effect.map(record => record ? {
          principal: formatSol(record.principal),
          totalDue: formatSol(record.totalDue),
          outstanding: formatSol(record.outstanding),
          dueAt: formatDueDate(record.dueAt),
          paid: record.outstanding === 0n,
        } : { notice: 'No Ravfia loan was found at that address on Devnet.' }),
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
        <p>Check the loan terms, due date, and amount owed on the Solana test network.</p>
      </div>
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-lookup">
      <h2 id="rf-lookup">Loan address</h2>
      <form key={loan ?? ''} className="rf-panel rf-form" method="get" action="/lending">
        <label htmlFor="loan-address">Loan account address</label>
        <input id="loan-address" name="loan" defaultValue={loan} required maxLength={44} autoComplete="off" spellCheck={false} aria-describedby="rf-loan-help" />
        <Button className="rf-button rf-dark" type="submit" weight="default"><span>Find loan</span><ArrowRight size={17} aria-hidden="true" /></Button>
        <p id="rf-loan-help">Use the address for the loan itself, not your wallet address. You do not need to connect a wallet.</p>
      </form>
      {result && ('notice' in result
        ? <p className="rf-result" role="status">{result.notice}</p>
        : <dl className="rf-panel rf-result rf-record">
          <div><dt>Amount owed</dt><dd>{result.outstanding} SOL</dd></div>
          <div><dt>Principal</dt><dd>{result.principal} SOL</dd></div>
          <div><dt>Original total due</dt><dd>{result.totalDue} SOL</dd></div>
          <div><dt>Due date (UTC)</dt><dd>{result.dueAt}</dd></div>
          <div><dt>Status</dt><dd>{result.paid ? 'Paid' : 'Outstanding'}</dd></div>
        </dl>)}
    </section>
  </Site>
}
