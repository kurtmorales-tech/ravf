import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, Copy, RefreshCw, ShieldCheck } from 'lucide-react'
import {
  createTokenReader, snapshotIsFresh, tokenDefinitions, tokenExplorerUrl, tokenSymbols, tokenTransactionUrl,
} from '../banking/tokens'
import type { MintActivity, TokenSnapshot, TokenSymbol } from '../banking/tokens'
import { Site, siteStyle } from '../site'
import tokensStyle from '../tokens.css?url'

export const Route = createFileRoute('/tokens')({
  head: () => ({
    meta: [
      { title: 'RVCN & RFCN · Ravfia tokens' },
      { name: 'description', content: 'Read mainnet supply, mint permissions, and recent activity for Ravfia RVCN and RFCN.' },
    ],
    links: [siteStyle, { rel: 'stylesheet', href: tokensStyle }],
  }),
  component: Tokens,
})

interface TokenState {
  snapshot?: TokenSnapshot
  activity?: MintActivity[]
  activityError?: string
  error?: string
  loading: boolean
}

function TokenAccount({ symbol }: { symbol: TokenSymbol }) {
  const [state, setState] = useState<TokenState>({ loading: true })
  const [revision, setRevision] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const definition = tokenDefinitions[symbol]

  useEffect(() => {
    let disposed = false
    let controller: AbortController | undefined
    let refreshTimer: ReturnType<typeof setTimeout>
    const freshnessTimer = setInterval(() => setNow(Date.now()), 5000)
    async function refresh() {
      controller = new AbortController()
      const deadline = setTimeout(() => controller?.abort(), 12_000)
      try {
        const reader = createTokenReader()
        const snapshot = await reader.snapshot(symbol, controller.signal)
        if (disposed) return
        setState(previous => ({ ...previous, snapshot, error: undefined, loading: false }))
        setNow(Date.now())
        try {
          const activity = await reader.activity(symbol, controller.signal)
          if (!disposed) setState(previous => ({ ...previous, activity, activityError: undefined }))
        } catch {
          if (!disposed) setState(previous => ({ ...previous, activity: undefined, activityError: 'Recent activity is temporarily unavailable.' }))
        }
      } catch (error) {
        if (!disposed) {
          const message = error instanceof Error && (
            error.message.includes('mint') || error.message.includes('mainnet') || error.message.includes('Token-2022')
          ) ? error.message : 'The network could not be reached. Refresh to try again.'
          setState(previous => ({ ...previous, loading: false, error: message }))
        }
      } finally {
        clearTimeout(deadline)
        if (!disposed) refreshTimer = setTimeout(refresh, 30_000)
      }
    }
    void refresh()
    return () => {
      disposed = true
      clearTimeout(refreshTimer)
      clearInterval(freshnessTimer)
      controller?.abort()
    }
  }, [symbol, revision])

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(definition.address)
      setCopyState('copied')
    } catch { setCopyState('failed') }
  }

  function exportSnapshot() {
    if (!state.snapshot) return
    const blob = new Blob([JSON.stringify({
      schemaVersion: 1, network: 'mainnet-beta', commitment: 'finalized',
      exportedAt: new Date().toISOString(),
      fresh: !state.error && snapshotIsFresh(state.snapshot),
      snapshot: state.snapshot, activity: state.activity ?? null,
      activityError: state.activityError ?? null,
      evidence: 'RPC observation. Verify independently with another provider.',
    }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${symbol.toLowerCase()}-mainnet-snapshot.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const fresh = !state.error && snapshotIsFresh(state.snapshot, now)
  const snapshot = state.snapshot
  const permission = (value: string | null | undefined) => !fresh ? 'Unverified' : value ? 'Authority active' : 'Permanently revoked'

  return <div className="rf-token-account">
    <div className="rf-token-heading">
      <div><h2>{symbol} overview</h2><p>Finalized mainnet data. Refreshes every 30 seconds.</p></div>
      <div className="rf-token-controls">
        <span className={`rf-token-status ${fresh ? 'rf-token-verified' : ''}`} role="status">
          {fresh ? 'Verified snapshot' : snapshot ? 'Last known data · stale' : state.loading ? 'Checking mainnet…' : 'Verification unavailable'}
        </span>
        <button className="rf-button" type="button" onClick={() => setRevision(value => value + 1)}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </button>
      </div>
    </div>
    {state.error && <p className="rf-token-notice" role="status">{state.error}</p>}
    <dl className="rf-token-metrics">
      <div><dt>Total units issued</dt><dd>{snapshot?.supply ?? 'Unavailable'}</dd></div>
      <div><dt>Decimal places</dt><dd>{snapshot?.decimals ?? '—'}</dd></div>
      <div><dt>Token standard</dt><dd>{snapshot ? 'Token-2022' : 'Unverified'}</dd></div>
    </dl>
    {snapshot && <div className="rf-token-observation">
      <p>Read {new Date(snapshot.observedAt).toLocaleString()} · finalized slot {snapshot.slot}</p>
      <button className="rf-button" type="button" onClick={exportSnapshot}>Export snapshot</button>
    </div>}
    <div className="rf-token-details">
      <section aria-labelledby="rf-token-address">
        <h3 id="rf-token-address">Token address</h3>
        <p>Use this address to identify {symbol} in a wallet or on Solana Explorer.</p>
        <code>{definition.address}</code>
        <div className="rf-actions">
          <button className="rf-button" type="button" onClick={copyAddress}>
            {copyState === 'copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copyState === 'copied' ? 'Copied' : 'Copy address'}
          </button>
          <a className="rf-button" href={tokenExplorerUrl(definition.address)} target="_blank" rel="noreferrer">
            Open in Explorer <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <p className="rf-token-copy-message" role="status">{copyState === 'failed' ? 'Copy is unavailable. Select the address above and copy it manually.' : ''}</p>
        <details>
          <summary>Published reference figures</summary>
          <p>{definition.publishedSupply} units and {definition.publishedDecimals} decimal places are recorded in the project repository. Compare them with the current mainnet reading above.</p>
        </details>
      </section>
      <section className="rf-token-permissions" aria-labelledby="rf-token-authorities">
        <ShieldCheck size={24} aria-hidden="true" />
        <h3 id="rf-token-authorities">Who can change the token?</h3>
        <dl>
          <div><dt>Issue new units</dt><dd>{permission(snapshot?.mintAuthority)}</dd></div>
          <div><dt>Freeze or thaw accounts</dt><dd>{permission(snapshot?.freezeAuthority)}</dd></div>
        </dl>
        <p>Revoking a permission removes it permanently. Holders can still burn units, reducing the supply.</p>
        <details>
          <summary>Advanced authority details</summary>
          <p>Mint authority</p><code>{snapshot?.mintAuthority ?? (fresh ? 'Revoked' : 'Unverified')}</code>
          <p>Freeze authority</p><code>{snapshot?.freezeAuthority ?? (fresh ? 'Revoked' : 'Unverified')}</code>
          <p>{snapshot ? `${snapshot.extensionTypes.length} mint extensions detected.` : 'Extensions await verification.'} Metadata update authority, transfer controls, and related programs require separate review.</p>
        </details>
      </section>
    </div>
    <section className="rf-token-activity" aria-labelledby="rf-token-activity-title">
      <div className="rf-token-heading"><div>
        <h3 id="rf-token-activity-title">Recent mint activity</h3>
        <p>Latest 12 finalized transactions referencing this mint. Transfers can reference token accounts instead.</p>
      </div></div>
      {!fresh && state.activity && <p className="rf-token-notice">This activity is from the last successful refresh.</p>}
      {state.activityError && <p className="rf-token-notice" role="status">{state.activityError}</p>}
      {!state.activity && !state.activityError && <p className="rf-token-empty">Activity will appear after a verified network connection.</p>}
      {state.activity?.length === 0 && <p className="rf-token-empty">No recent transactions were returned for this mint.</p>}
      {Boolean(state.activity?.length) && <div className="rf-token-table" tabIndex={0} aria-label="Scrollable mint transactions">
        <table>
          <caption className="rf-token-sr">Recent {symbol} mainnet transactions</caption>
          <thead><tr><th scope="col">Transaction</th><th scope="col">Result</th><th scope="col">Time</th></tr></thead>
          <tbody>{state.activity?.map(record => <tr key={record.signature}>
            <td><a href={tokenTransactionUrl(record.signature)} target="_blank" rel="noreferrer" aria-label={`View transaction ${record.signature}`}>
              {record.signature.slice(0, 12)}… <ArrowUpRight size={14} aria-hidden="true" />
            </a></td>
            <td>{record.succeeded ? 'Succeeded' : 'Failed'}</td>
            <td>{record.time === null ? 'Time unavailable' : new Date(record.time).toLocaleString()}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </div>
}

function Tokens() {
  const [symbol, setSymbol] = useState<TokenSymbol>('RVCN')
  return <Site>
    <section className="rf-page rf-token-hero">
      <div className="rf-wrap">
        <p className="rf-token-network">Solana Mainnet · Token information</p>
        <h1>Two tokens.<br />One clear view.</h1>
        <p>See the supply, permissions, and latest activity for Ravfia’s RVCN and RFCN tokens.</p>
        <Link className="rf-token-wallet-link" to="/solana">Open the separate Devnet wallet <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
    </section>
    <section className="rf-wrap rf-content rf-token-content" aria-label="Token dashboard">
      <div className="rf-token-picker" role="group" aria-label="Choose a Ravfia token">
        {tokenSymbols.map(token => <button type="button" key={token} aria-pressed={symbol === token} onClick={() => setSymbol(token)}>{token}</button>)}
      </div>
      <TokenAccount key={symbol} symbol={symbol} />
    </section>
  </Site>
}
