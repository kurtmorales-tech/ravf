import { createFileRoute } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { Effect } from 'effect'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { address } from '@solana/kit'
import {
  DEVNET_USDC_MINT, EarnApiError, cancelEarnOperation, decodeUsdcAmount, fetchEarnActivity,
  fetchEarnPositions, formatUsdc, isCompletedOperation, isTerminalOperation, nextActionForSubmit,
  pollEarnOperation, prepareEarnDeposit, prepareEarnWithdrawal, submitEarnOperation,
} from '../banking/earn'
import type { EarnOperation, EarnPosition } from '../banking/earn'
import { bankingRuntime, chain, verifySignedTransaction } from '../banking/solana'
import { compatibleAccounts, discoverWallets } from '../banking/wallet.ts'
import type { Wallet, WalletAccount } from '../banking/wallet.ts'
import { Site, siteStyle } from '../site'

export const Route = createFileRoute('/earn')({
  head: () => ({ meta: [{ title: 'Earn · Ravfina' }], links: [siteStyle] }),
  // Earn data comes from the ravfia-sdp-earn Worker after a wallet connects;
  // there is nothing to server-render for the empty state.
  ssr: false,
  component: Earn,
})

function Earn() {
  return <Site>
    <section className="rf-page">
      <div className="rf-wrap">
        <h1>Earn on your USDC</h1>
        <p>Deposit USDC into the Steakhouse USDC strategy (Kamino, instant liquidity) on Solana Devnet. You sign from your own wallet, and the Solana Developer Platform tracks your balance and earnings.</p>
      </div>
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-earn">
      <h2 id="rf-earn">Your earn account</h2>
      <EarnPanel />
    </section>
  </Site>
}

// Render an SDP amount ({ mint, value } in smallest units) or any other
// JSON-safe value SDP returns, without assuming more of its shape.
function describeValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object' && 'value' in value && typeof (value as { value: unknown }).value === 'string') {
    const amount = value as { mint?: unknown; value: string }
    try {
      const units = BigInt(amount.value)
      return DEVNET_USDC_MINT !== '' && amount.mint === DEVNET_USDC_MINT
        ? `${formatUsdc(units)} USDC`
        : `${units.toLocaleString('en-US')} smallest units (mint ${String(amount.mint ?? 'unknown')})`
    } catch {
      return amount.value
    }
  }
  return JSON.stringify(value)
}

function TermsList({ terms }: { terms: Record<string, unknown> }) {
  const entries = Object.entries(terms).filter(([, value]) => value !== undefined)
  if (entries.length === 0) return null
  return <dl className="rf-record">
    {entries.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{describeValue(value)}</dd></div>)}
  </dl>
}

function PositionSummary({ position }: { position: EarnPosition }) {
  const fields = ['strategyId', 'shares', 'balance', 'value', 'earnings', 'status']
    .filter(field => position[field] !== undefined)
  return <dl className="rf-record">
    <div><dt>Position</dt><dd>{position.id}</dd></div>
    {fields.map(field => <div key={field}><dt>{field}</dt><dd>{describeValue(position[field])}</dd></div>)}
  </dl>
}

interface ReviewState {
  kind: 'deposit' | 'withdraw'
  operation: EarnOperation
  idempotencyKey: string
  label: string
}

function EarnPanel() {
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [walletChoice, setWalletChoice] = useState<Wallet>()
  const [wallet, setWallet] = useState<Wallet>()
  const [accounts, setAccounts] = useState<WalletAccount[]>([])
  const [selected, setSelected] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const [positions, setPositions] = useState<EarnPosition[]>()
  const [activity, setActivity] = useState<EarnOperation[]>()
  const [loadError, setLoadError] = useState('')
  const [amount, setAmount] = useState('')
  const [review, setReview] = useState<ReviewState>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [receipt, setReceipt] = useState<{ label: string; status: string; operationId: string }>()
  const locked = useRef(false)
  const loadSequence = useRef(0)
  // One idempotency key per prepare intent (same owner + amount, or same
  // position): if a prepare response is lost and the user reviews again,
  // the retry reuses the key and SDP returns the same operation.
  const prepareKeys = useRef(new Map<string, string>())
  function prepareKey(intent: string) {
    const existing = prepareKeys.current.get(intent)
    if (existing) return existing
    const created = crypto.randomUUID()
    prepareKeys.current.set(intent, created)
    return created
  }

  useEffect(() => discoverWallets(setWallets), [])

  // Follow account switches in the connected wallet, like the lending page
  // does. A switch invalidates anything prepared for the previous account:
  // an operation is prepared for one owner and must never be signed or
  // submitted by another.
  useEffect(() => {
    if (!wallet) return
    return wallet.features['standard:events'].on('change', change => {
      const available = compatibleAccounts(change.accounts ?? [])
      setAccounts(available)
      setSelected(previous => {
        const next = available.some(entry => entry.address === previous) ? previous : ''
        if (next !== previous) {
          loadSequence.current += 1
          setPositions(undefined)
          setActivity(undefined)
          setReview(undefined)
          setReceipt(undefined)
          setError('')
        }
        return next
      })
    })
  }, [wallet])

  const payer = selected || ''
  const walletChoiceIndex = walletChoice ? wallets.indexOf(walletChoice) : -1

  function disconnect() {
    loadSequence.current += 1
    setWallet(undefined)
    setAccounts([])
    setSelected('')
    setWalletChoice(undefined)
    setPositions(undefined)
    setActivity(undefined)
    setReview(undefined)
    setReceipt(undefined)
    setAmount('')
    setBusy('')
    setConnectionError('')
    setError('')
    setLoadError('')
  }

  // Each load carries a sequence number; a slower load for a previous
  // account (or from before a disconnect) never overwrites newer state.
  // Positions and activity load independently so one failing endpoint does
  // not discard the other's data.
  async function loadAccount(owner: string) {
    const sequence = ++loadSequence.current
    setLoadError('')
    const failures: string[] = []
    const positionsResult = await fetchEarnPositions(owner).catch(cause => {
      failures.push(cause instanceof EarnApiError ? cause.message : 'Could not load your earn positions.')
      return undefined
    })
    const activityResult = await fetchEarnActivity(owner).catch(cause => {
      failures.push(cause instanceof EarnApiError ? cause.message : 'Could not load your earn activity.')
      return undefined
    })
    if (sequence !== loadSequence.current) return
    if (positionsResult) setPositions(positionsResult)
    if (activityResult) setActivity(activityResult)
    if (failures.length > 0) setLoadError(failures[0])
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (connecting) return
    const next = wallets[walletChoiceIndex]
    if (!next) return
    setConnecting(true)
    setConnectionError('')
    try {
      const result = await next.features['standard:connect'].connect()
      const available = compatibleAccounts(result.accounts)
      if (available.length === 0) {
        setConnectionError('Switch your wallet to a Solana Devnet account, then try again.')
        return
      }
      setAccounts(available)
      setSelected(available[0].address)
      setWallet(next)
      // The [payer] effect below loads the account for the new selection.
    } catch {
      setConnectionError('Could not connect. Unlock your wallet and approve the connection to try again.')
    } finally {
      setConnecting(false)
    }
  }

  useEffect(() => {
    if (wallet && payer) void loadAccount(payer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payer])

  async function prepareDeposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!payer || locked.current) return
    locked.current = true
    setBusy('Preparing deposit…')
    setError('')
    try {
      const units = decodeUsdcAmount(amount.trim())
      const prepared = await prepareEarnDeposit({
        ownerAddress: payer,
        amount: { mint: DEVNET_USDC_MINT, value: units.toString() },
        idempotencyKey: prepareKey(`deposit|${payer}|${units}`),
      })
      setReview({
        kind: 'deposit',
        operation: prepared.operation,
        idempotencyKey: prepared.idempotencyKey,
        label: `Deposit ${formatUsdc(units)} USDC`,
      })
    } catch (cause) {
      setError(cause instanceof EarnApiError ? cause.message : 'Deposit review is temporarily unavailable.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function prepareWithdraw(position: EarnPosition) {
    if (!payer || locked.current) return
    locked.current = true
    setBusy('Preparing withdrawal…')
    setError('')
    try {
      const prepared = await prepareEarnWithdrawal({
        positionId: position.id,
        amount: { kind: 'all' },
        idempotencyKey: prepareKey(`withdraw|${position.id}`),
      })
      setReview({
        kind: 'withdraw',
        operation: prepared.operation,
        idempotencyKey: prepared.idempotencyKey,
        label: `Withdraw full position ${position.id}`,
      })
    } catch (cause) {
      setError(cause instanceof EarnApiError ? cause.message : 'Withdrawal review is temporarily unavailable.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function approve() {
    if (!wallet || !review || locked.current) return
    const account = accounts.find(entry => entry.address === payer)
    if (!account) {
      setError('The connected wallet account changed. Reconnect and review the operation again.')
      return
    }
    locked.current = true
    setBusy('Waiting for wallet…')
    setError('')
    // The phases are reported separately, like the lending flow: a wallet
    // rejection is not a submit failure, and once SDP has accepted a submit
    // the operation must be tracked, never blindly retried.
    let phase: 'sign' | 'submit' | 'track' = 'sign'
    try {
      const action = nextActionForSubmit(review.operation, payer)
      let signedBytes: Uint8Array | undefined
      try {
        const [result] = await wallet.features['solana:signTransaction'].signTransaction({
          account,
          chain,
          transaction: action.transactionBytes,
        })
        signedBytes = result?.signedTransaction
      } catch {
        signedBytes = undefined
      }
      if (!signedBytes) {
        setError('The wallet did not approve the operation. Nothing was submitted.')
        return
      }
      // Same guard as the lending flow: the signed bytes must cover exactly
      // the transaction SDP returned and was reviewed, or nothing is sent.
      const signed = await bankingRuntime.runPromise(Effect.result(
        verifySignedTransaction(action.transaction, signedBytes, address(payer)),
      ))
      if (signed._tag === 'Failure') {
        setError(signed.failure.message)
        return
      }
      phase = 'submit'
      // verifySignedTransaction returns the base64 wire form of the signed
      // transaction, which is exactly what SDP asks for as signedTransaction.
      const submitted = await submitEarnOperation({
        operationId: review.operation.id,
        actionId: action.actionId,
        version: action.version,
        idempotencyKey: review.idempotencyKey,
        signedTransaction: signed.success.wire,
      })
      const label = review.label
      setReview(undefined)
      setReceipt({ label, status: 'Submitted. Tracking on Devnet…', operationId: submitted.id })
      phase = 'track'
      setBusy('Tracking…')
      const final = await pollEarnOperation(submitted.id, operation => {
        setReceipt({ label, status: `Status: ${operation.status ?? 'pending'}`, operationId: operation.id })
      })
      setReceipt({
        label,
        operationId: final.id,
        status: isCompletedOperation(final)
          ? 'Completed on Devnet'
          : isTerminalOperation(final)
            ? `Finished with status: ${final.status ?? 'unknown'}. Review your earn activity before trying again.`
            : 'Still processing on Devnet. Check your earn activity for the final status; do not submit it again.',
      })
      await loadAccount(payer)
    } catch (cause) {
      const message = cause instanceof EarnApiError ? cause.message : 'The Earn service is temporarily unavailable.'
      if (phase === 'track') {
        // SDP already accepted this operation. Point at tracking, not retry.
        setReceipt(previous => previous && {
          ...previous,
          status: 'Submitted, but tracking failed. Check your earn activity for the final status; do not submit it again.',
        })
        await loadAccount(payer).catch(() => undefined)
      } else if (phase === 'submit') {
        setError(`Could not submit the operation. ${message}`)
      } else {
        setError(message)
      }
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  return <div>
    {wallet && <div className="rf-panel rf-form">
      <label htmlFor="earn-account">Wallet account</label>
      <select id="earn-account" value={selected} disabled={busy !== ''}
        onChange={event => {
          // Same invalidation as a wallet-side account switch: anything
          // prepared for the previous account is discarded.
          loadSequence.current += 1
          setPositions(undefined)
          setActivity(undefined)
          setReview(undefined)
          setReceipt(undefined)
          setError('')
          setSelected(event.target.value)
        }}>
        {accounts.map(entry => <option key={entry.address} value={entry.address}>{entry.address}</option>)}
      </select>
      <button className="rf-button" type="button" onClick={disconnect} disabled={busy !== ''}>Disconnect</button>
    </div>}
    {!wallet ? (
      <form className="rf-panel rf-form" onSubmit={connect}>
        <label htmlFor="earn-wallet">Wallet</label>
        {wallets.length ? (
          <select id="earn-wallet" value={walletChoiceIndex} onChange={event => setWalletChoice(wallets[Number(event.target.value)])}>
            <option value={-1}>Choose a wallet</option>
            {wallets.map((entry, index) => <option key={entry.name} value={index}>{entry.name}</option>)}
          </select>
        ) : <p>No compatible wallet found. Install a Solana wallet that supports Devnet, then reload this page.</p>}
        <button className="rf-button rf-accent" type="submit" disabled={walletChoiceIndex < 0 || connecting}>
          {connecting ? 'Connecting…' : 'Connect wallet'}
        </button>
        {connectionError && <p role="alert">{connectionError}</p>}
      </form>
    ) : receipt ? (
      <section className="rf-panel rf-repay" aria-labelledby="rf-earn-receipt">
        <h3 id="rf-earn-receipt">{receipt.label}</h3>
        <p role="status">{receipt.status}</p>
        <p>Operation: {receipt.operationId}</p>
        {error && <p role="alert">{error}</p>}
        <button className="rf-button rf-accent" type="button" onClick={() => { setReceipt(undefined); setAmount(''); setError('') }}>
          Back to your earn account
        </button>
      </section>
    ) : review ? (
      <section className="rf-panel rf-repay" aria-labelledby="rf-earn-review">
        <h3 id="rf-earn-review">Review: {review.label}</h3>
        <p>Check the terms below. Your wallet will ask you to sign exactly this operation; nothing is sent until you approve it there.</p>
        <p>Operation: {review.operation.id}</p>
        {review.operation.terms && <TermsList terms={review.operation.terms} />}
        <button className="rf-button rf-accent" type="button" onClick={approve} disabled={busy !== ''}>
          {busy || `Approve ${review.kind}`}
        </button>
        <button className="rf-button" type="button" disabled={busy !== ''}
          onClick={() => {
            // Abandoning a review discards the preparation when SDP allows
            // it, so it cannot be submitted later by accident.
            const abandoned = review
            setReview(undefined)
            setError('')
            if (abandoned.operation.canCancel) {
              void cancelEarnOperation({
                operation: abandoned.operation,
                idempotencyKey: abandoned.idempotencyKey,
              }).catch(() => undefined)
            }
          }}>Back</button>
        {error && <p role="alert">{error}</p>}
      </section>
    ) : payer === '' ? (
      <p className="rf-result" role="status">The connected wallet has no Devnet account selected. Reconnect and choose an account to use Earn.</p>
    ) : (
      <>
        {loadError && <p className="rf-result" role="alert">{loadError}</p>}
        {error && <p className="rf-result" role="alert">{error}</p>}
        <section className="rf-panel rf-repay" aria-labelledby="rf-earn-positions">
          <h3 id="rf-earn-positions">Positions</h3>
          {positions === undefined ? <p>{loadError ? 'Positions could not be loaded.' : 'Loading your positions…'}</p>
            : positions.length === 0 ? <p>No earn positions yet for this wallet on Devnet.</p>
            : positions.map(position => <div key={position.id}>
                <PositionSummary position={position} />
                <button className="rf-button" type="button" disabled={busy !== ''}
                  aria-label={`Withdraw full position ${position.id}`}
                  onClick={() => void prepareWithdraw(position)}>
                  Withdraw full position
                </button>
              </div>)}
        </section>
        <section className="rf-panel rf-repay" aria-labelledby="rf-earn-deposit">
          <h3 id="rf-earn-deposit">Deposit USDC</h3>
          {DEVNET_USDC_MINT === '' ? (
            <p role="status">Deposits are not open yet: the Devnet USDC mint for this strategy still has to be confirmed from the Solana Developer Platform.</p>
          ) : (
            <form className="rf-form" onSubmit={prepareDeposit}>
              <label htmlFor="earn-amount">Amount (USDC)</label>
              <input id="earn-amount" value={amount} onChange={event => setAmount(event.target.value)}
                required inputMode="decimal" autoComplete="off" spellCheck={false}
                aria-describedby="rf-earn-help" placeholder="e.g. 25.00" />
              <button className="rf-button rf-accent" type="submit" disabled={busy !== ''}>
                {busy || 'Review deposit'} <ArrowRight size={17} />
              </button>
              <p id="rf-earn-help">Deposits go into the Steakhouse USDC strategy on Devnet. Test funds only.</p>
            </form>
          )}
        </section>
        <section className="rf-panel rf-repay" aria-labelledby="rf-earn-activity">
          <h3 id="rf-earn-activity">Activity</h3>
          {activity === undefined ? <p>{loadError ? 'Activity could not be loaded.' : 'Loading your activity…'}</p>
            : activity.length === 0 ? <p>No earn activity yet for this wallet on Devnet.</p>
            : <dl className="rf-record">
                {activity.map(operation => <div key={operation.id}>
                  <dt>{operation.id}</dt><dd>{operation.status ?? 'pending'}</dd>
                </div>)}
              </dl>}
        </section>
      </>
    )}
  </div>
}
