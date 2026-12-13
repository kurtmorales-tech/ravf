import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AccountRole, address, blockhash, compileTransaction, createTransactionMessage, generateKeyPairSigner,
  getAddressEncoder, getSignatureFromTransaction, getTransactionDecoder, getTransactionEncoder, pipe,
  partiallySignTransaction, setTransactionMessageFeePayer, setTransactionMessageLifetimeUsingBlockhash, signTransaction,
} from '@solana/kit'
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system'
import { Effect } from 'effect'
import {
  buildFundInstruction, buildRepayInstruction, decodeMarket, decodeTransfer, deriveLoanAddress,
  deriveMarketAddress, formatSol, prepareFund, verifySignedFundTransaction, verifySignedTransaction,
} from './solana.ts'

const payer = address('11111111111111111111111111111111')
const recipient = address('SysvarRent111111111111111111111111111111111')
const loanAddress = address('Vote111111111111111111111111111111111111111')

test('SOL decimal inputs convert to exact lamports', async () => {
  const result = await Effect.runPromise(decodeTransfer({ recipient, amount: '12.000000001' }, payer))
  assert.equal(result.amount, 12_000_000_001n)
  assert.equal(formatSol(result.amount), '12.000000001')
  assert.equal(formatSol(100_000_000_000_000_000n), '100,000,000')
})

test('rejects self-transfers, invalid addresses, and invalid amounts', async () => {
  for (const [to, amount] of [[payer, '1'], ['bad!', '1'], [recipient, '0'], [recipient, '-1'], [recipient, '0.0000000001'], [recipient, '1e3']]) {
    assert.equal((await Effect.runPromise(Effect.result(decodeTransfer({ recipient: to, amount }, payer))))._tag, 'Failure')
  }
})

test('wallet signature must cover the reviewed transaction message', async () => {
  const signer = await generateKeyPairSigner()
  const makeTransaction = (hash: string) => pipe(
    createTransactionMessage({ version: 0 }),
    message => setTransactionMessageFeePayer(signer.address, message),
    message => setTransactionMessageLifetimeUsingBlockhash({
      blockhash: blockhash(hash), lastValidBlockHeight: 200n,
    }, message),
    compileTransaction,
  )
  const reviewed = makeTransaction(payer)
  const signed = await signTransaction([signer.keyPair], reviewed)
  const bytes = Uint8Array.from(getTransactionEncoder().encode(signed))
  const approved = await Effect.runPromise(verifySignedTransaction(reviewed, bytes, signer.address))
  assert.equal(approved.signature, getSignatureFromTransaction(signed))

  const changed = await signTransaction([signer.keyPair], makeTransaction(recipient))
  const changedBytes = Uint8Array.from(getTransactionEncoder().encode(changed))
  const forgedBytes = bytes.slice()
  forgedBytes[1] ^= 1
  for (const candidate of [changedBytes, forgedBytes]) {
    assert.equal((await Effect.runPromise(Effect.result(
      verifySignedTransaction(reviewed, candidate, signer.address),
    )))._tag, 'Failure')
  }
})

test('devnet workflow prepares, broadcasts, and confirms the same transaction', async (context) => {
  const signer = await generateKeyPairSigner()
  const calls: string[] = []
  let rejectSimulation = false
  let expectedWire: string | undefined
  let expectedSignature: string | undefined
  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://api.devnet.solana.com')
    const { id, method, params } = JSON.parse(String(init?.body))
    calls.push(method)
    let result: unknown
    switch (method) {
      case 'getLatestBlockhash':
        result = { context: { slot: 1 }, value: { blockhash: payer, lastValidBlockHeight: 200 } }
        break
      case 'getFeeForMessage':
        result = { context: { slot: 1 }, value: 5000 }
        break
      case 'simulateTransaction':
        assert.equal(params[1].sigVerify, false)
        result = { context: { slot: 1 }, value: { err: rejectSimulation ? 'InsufficientFundsForFee' : null, logs: [] } }
        break
      case 'sendTransaction':
        assert.equal(params[0], expectedWire)
        result = expectedSignature
        break
      case 'getSignatureStatuses':
        assert.deepEqual(params[0], [expectedSignature])
        result = { context: { slot: 1 }, value: [{ slot: 1, confirmationStatus: 'confirmed', err: null }] }
        break
      default:
        throw new Error(`Unexpected RPC method ${method}`)
    }
    return Response.json({ jsonrpc: '2.0', id, result })
  })

  const { bankingRuntime, broadcastTransfer, prepareTransfer, watchTransfer } = await import('./solana.ts')
  const input = { recipient, amount: '0.123456789' }

  rejectSimulation = true
  const rejected = await bankingRuntime.runPromise(Effect.result(prepareTransfer(input, signer.address)))
  assert.equal(rejected._tag, 'Failure')
  assert.deepEqual(calls, ['getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction'])

  rejectSimulation = false
  calls.length = 0
  const prepared = await bankingRuntime.runPromise(prepareTransfer(input, signer.address))
  assert.equal(prepared.amount, 123456789n)
  assert.equal(prepared.fee, 5000n)
  const signed = await signTransaction([signer.keyPair], prepared.transaction)
  const bytes = Uint8Array.from(getTransactionEncoder().encode(signed))
  const verified = await Effect.runPromise(verifySignedTransaction(prepared.transaction, bytes, signer.address))
  expectedWire = Buffer.from(bytes).toString('base64')
  expectedSignature = verified.signature
  assert.equal(await bankingRuntime.runPromise(broadcastTransfer(verified.wire)), expectedSignature)
  assert.equal(await bankingRuntime.runPromise(watchTransfer(verified.signature)), 'confirmed')
  assert.deepEqual(calls, ['getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction', 'sendTransaction', 'getSignatureStatuses'])
})

test('transaction status lookup is read-only and missing status is unknown', async (context) => {
  const { signature } = await import('@solana/kit')
  const { bankingRuntime, lookupTransferStatus } = await import('./solana.ts')
  const original = signature('1'.repeat(64))
  let found = false
  const methods: string[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method, params } = JSON.parse(String(init?.body))
    methods.push(method)
    assert.deepEqual(params, [[original], { searchTransactionHistory: true }])
    return Response.json({ jsonrpc: '2.0', id, result: {
      context: { slot: 1 }, value: [found ? { slot: 1, confirmationStatus: 'finalized', err: null } : null],
    } })
  })
  assert.equal(await bankingRuntime.runPromise(lookupTransferStatus(original)), 'unknown')
  found = true
  assert.equal(await bankingRuntime.runPromise(lookupTransferStatus(original)), 'confirmed')
  assert.deepEqual(methods, ['getSignatureStatuses', 'getSignatureStatuses'])
})

test('loan lookup reads only RavF loan accounts and preserves exact lamports', async (context) => {
  const { bankingRuntime, programAddress, readLoan } = await import('./solana.ts')
  const market = address('Stake11111111111111111111111111111111111111')
  const data = Buffer.alloc(153)
  data.set([20, 195, 70, 117, 165, 227, 182, 1])
  data.set(getAddressEncoder().encode(market), 8)
  data.set(getAddressEncoder().encode(recipient), 40)
  data.set(getAddressEncoder().encode(payer), 72)
  data.writeBigUInt64LE(10_000_000_001n, 112)
  data.writeBigUInt64LE(11_000_000_001n, 120)
  data.writeBigInt64LE(1_800_000_000n, 128)
  data.writeBigUInt64LE(2_000_000_001n, 136)
  let owner: string = programAddress
  let exists = true
  let executable = false

  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://api.devnet.solana.com')
    const { id, method, params } = JSON.parse(String(init?.body))
    assert.equal(method, 'getAccountInfo')
    assert.equal(params[0], recipient)
    const value = exists ? { data: [data.toString('base64'), 'base64'], owner, executable } : null
    // Devnet can return the rent-exempt u64 sentinel as a JSON number.
    const account = value ? `${JSON.stringify(value).slice(0, -1)},"rentEpoch":18446744073709551615}` : 'null'
    return new Response(`{"jsonrpc":"2.0","id":${JSON.stringify(id)},"result":{"context":{"slot":1},"value":${account}}}`, {
      headers: { 'content-type': 'application/json' },
    })
  })

  const lookup = () => bankingRuntime.runPromise(readLoan(recipient))
  assert.deepEqual(await lookup(), {
    market,
    lender: recipient,
    borrower: payer,
    principal: 10_000_000_001n,
    totalDue: 11_000_000_001n,
    dueAt: 1_800_000_000n,
    outstanding: 2_000_000_001n,
  })
  owner = payer
  assert.equal(await lookup(), null)
  owner = programAddress
  executable = true
  assert.equal(await lookup(), null)
  executable = false
  data[0] = 0
  assert.equal(await lookup(), null)
  exists = false
  assert.equal(await lookup(), null)
})

test('loan lookup distinguishes a paid-off loan from a missing record or RPC error', async (context) => {
  const { bankingRuntime, programAddress, readLoan } = await import('./solana.ts')
  const bytes = Buffer.alloc(153)
  bytes.set([20, 195, 70, 117, 165, 227, 182, 1])
  bytes.set(getAddressEncoder().encode(recipient), 40)
  bytes.set(getAddressEncoder().encode(payer), 72)
  bytes.writeBigUInt64LE(100_000_000n, 112)
  bytes.writeBigUInt64LE(110_000_000n, 120)
  bytes.writeBigUInt64LE(0n, 136)
  let result: 'paid' | 'missing' | 'unavailable' = 'paid'
  const fetchMock = context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://api.devnet.solana.com')
    assert.equal(init?.method, 'POST')
    const request = JSON.parse(String(init?.body))
    assert.equal(request.method, 'getAccountInfo')
    assert.deepEqual(request.params, [recipient, { encoding: 'base64', commitment: 'confirmed' }])
    if (result === 'unavailable') return new Response(null, { status: 503 })
    const value = result === 'missing'
      ? null
      : { owner: programAddress, executable: false, data: [bytes.toString('base64'), 'base64'] }
    return Response.json({ jsonrpc: '2.0', id: request.id, result: { context: { slot: 1 }, value } })
  })

  const lookup = () => bankingRuntime.runPromise(readLoan(recipient))
  const paid = await lookup()
  assert.equal(paid?.outstanding, 0n)
  assert.equal(paid?.totalDue, 110_000_000n)

  result = 'missing'
  assert.equal(await lookup(), null)

  result = 'unavailable'
  await assert.rejects(lookup(), /Could not read the account from Devnet/)
  assert.equal(fetchMock.mock.callCount(), 3)
})

test('wallet balance remains available when recent activity fails', async (context) => {
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    if (method === 'getBalance') {
      return Response.json({ jsonrpc: '2.0', id, result: { context: { slot: 1 }, value: 2_000_000_000 } })
    }
    assert.equal(method, 'getSignaturesForAddress')
    return Response.json({ jsonrpc: '2.0', id, error: { code: -32000, message: 'Activity unavailable' } })
  })

  const { bankingRuntime, readAccount } = await import('./solana.ts')
  const snapshot = await bankingRuntime.runPromise(readAccount(payer))
  assert.equal(snapshot.balance, 2_000_000_000n)
  assert.equal(snapshot.balanceError, undefined)
  assert.equal(snapshot.activity, undefined)
  assert.equal(snapshot.activityError, 'Could not load your devnet activity.')
})

test('wallet history requests token accounts, cursor pages, and both sort orders', async (context) => {
  const requests: unknown[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method, params } = JSON.parse(String(init?.body))
    assert.equal(method, 'getTransactionsForAddress')
    requests.push(params)
    return Response.json({ jsonrpc: '2.0', id, result: { data: [], paginationToken: requests.length === 1 ? '42:1' : null } })
  })

  const { bankingRuntime, readHistory } = await import('./solana.ts')
  const first = await bankingRuntime.runPromise(readHistory(payer, 'desc'))
  assert.equal(first.paginationToken, '42:1')
  const second = await bankingRuntime.runPromise(readHistory(payer, 'asc', first.paginationToken!))
  assert.equal(second.paginationToken, null)
  assert.deepEqual(requests, [
    [payer, { commitment: 'confirmed', filters: { tokenAccounts: 'all' }, limit: 20, sortOrder: 'desc', transactionDetails: 'signatures' }],
    [payer, { commitment: 'confirmed', filters: { tokenAccounts: 'all' }, limit: 20, sortOrder: 'asc', transactionDetails: 'signatures', paginationToken: '42:1' }],
  ])
})

test('recent address activity remains available when history RPC is unsupported', async (context) => {
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    if (method === 'getTransactionsForAddress') {
      return Response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
    }
    if (method === 'getBalance') {
      return Response.json({ jsonrpc: '2.0', id, result: { context: { slot: 1 }, value: 1_000_000_000 } })
    }
    assert.equal(method, 'getSignaturesForAddress')
    return Response.json({ jsonrpc: '2.0', id, result: [{ signature: 'test-signature', blockTime: null, err: null, confirmationStatus: 'confirmed', slot: 1 }] })
  })

  const { bankingRuntime, readAccount, readHistory } = await import('./solana.ts')
  const history = await bankingRuntime.runPromise(Effect.result(readHistory(payer, 'desc')))
  assert.equal(history._tag, 'Failure')
  const recent = await bankingRuntime.runPromise(readAccount(payer))
  assert.equal(recent.activity?.[0].signature, 'test-signature')
})

test('repay instruction encodes the Anchor discriminator, accounts, and args', async () => {
  const { programAddress } = await import('./solana.ts')
  const instruction = buildRepayInstruction({
    borrower: payer,
    lender: recipient,
    loan: loanAddress,
    amount: 20_000_000n,
    expectedRemaining: 55_000_000n,
  })
  assert.equal(instruction.programAddress, programAddress)
  assert.deepEqual(instruction.accounts, [
    { address: payer, role: AccountRole.WRITABLE_SIGNER },
    { address: recipient, role: AccountRole.WRITABLE },
    { address: loanAddress, role: AccountRole.WRITABLE },
    { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
  ])
  // Discriminator sha256("global:repay_loan")[:8], then amount and expected
  // remaining as u64 little-endian. Same bytes the devnet pilot sends.
  const expected = Buffer.alloc(24)
  expected.set([224, 93, 144, 77, 61, 17, 137, 54])
  expected.writeBigUInt64LE(20_000_000n, 8)
  expected.writeBigUInt64LE(55_000_000n, 16)
  assert.deepEqual(Buffer.from(instruction.data), expected)
})

test('repay flow re-reads the loan, caps the amount, and confirms the same transaction', async (context) => {
  const { bankingRuntime, broadcastTransfer, prepareRepay, programAddress, watchTransfer } = await import('./solana.ts')
  const signer = await generateKeyPairSigner()
  const data = Buffer.alloc(153)
  data.set([20, 195, 70, 117, 165, 227, 182, 1])
  data.set(getAddressEncoder().encode(recipient), 8)
  data.set(getAddressEncoder().encode(recipient), 40)
  data.set(getAddressEncoder().encode(signer.address), 72)
  data.writeBigUInt64LE(50_000_000n, 112)
  data.writeBigUInt64LE(55_000_000n, 120)
  data.writeBigInt64LE(1_800_000_000n, 128)
  data.writeBigUInt64LE(55_000_000n, 136)
  const calls: string[] = []
  let rejectSimulation = false
  let expectedWire: string | undefined
  let expectedSignature: string | undefined
  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://api.devnet.solana.com')
    const { id, method, params } = JSON.parse(String(init?.body))
    calls.push(method)
    let result: unknown
    switch (method) {
      case 'getAccountInfo':
        assert.equal(params[0], loanAddress)
        result = { context: { slot: 1 }, value: { data: [data.toString('base64'), 'base64'], owner: programAddress, executable: false } }
        return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), {
          headers: { 'content-type': 'application/json' },
        })
      case 'getLatestBlockhash':
        result = { context: { slot: 1 }, value: { blockhash: payer, lastValidBlockHeight: 200 } }
        break
      case 'getFeeForMessage':
        result = { context: { slot: 1 }, value: 5000 }
        break
      case 'simulateTransaction':
        assert.equal(params[1].sigVerify, false)
        result = { context: { slot: 1 }, value: { err: rejectSimulation ? 'InstructionError' : null, logs: [] } }
        break
      case 'sendTransaction':
        assert.equal(params[0], expectedWire)
        result = expectedSignature
        break
      case 'getSignatureStatuses':
        assert.deepEqual(params[0], [expectedSignature])
        result = { context: { slot: 1 }, value: [{ slot: 1, confirmationStatus: 'confirmed', err: null }] }
        break
      default:
        throw new Error(`Unexpected RPC method ${method}`)
    }
    return Response.json({ jsonrpc: '2.0', id, result })
  })

  const prepare = (amount: string) =>
    bankingRuntime.runPromise(Effect.result(prepareRepay({ amount }, loanAddress, signer.address)))

  // A non-borrower wallet is rejected after the loan read, before any
  // blockhash, fee, or simulation call.
  calls.length = 0
  const stranger = await bankingRuntime.runPromise(Effect.result(
    prepareRepay({ amount: '0.02' }, loanAddress, payer),
  ))
  assert.equal(stranger._tag, 'Failure')
  assert.match(stranger.failure.message, /not the borrower/)
  assert.deepEqual(calls, ['getAccountInfo'])

  // Overpaying never reaches the network: only the fresh loan read happens.
  calls.length = 0
  const overpay = await prepare('0.06')
  assert.equal(overpay._tag, 'Failure')
  assert.match(overpay.failure.message, /no more than the remaining balance/)
  assert.deepEqual(calls, ['getAccountInfo'])

  // A failed simulation reports the likely causes, not a retry.
  calls.length = 0
  rejectSimulation = true
  const stale = await prepare('0.02')
  assert.equal(stale._tag, 'Failure')
  assert.match(stale.failure.message, /did not pass Devnet’s checks/)
  assert.deepEqual(calls, ['getAccountInfo', 'getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction'])

  rejectSimulation = false
  calls.length = 0
  const prepared = await prepare('0.02')
  assert.equal(prepared._tag, 'Success')
  if (prepared._tag !== 'Success') return
  assert.equal(prepared.success.amount, 20_000_000n)
  assert.equal(prepared.success.expectedRemaining, 55_000_000n)
  assert.equal(prepared.success.fee, 5000n)
  const signed = await signTransaction([signer.keyPair], prepared.success.transaction)
  const bytes = Uint8Array.from(getTransactionEncoder().encode(signed))
  const verified = await Effect.runPromise(verifySignedTransaction(prepared.success.transaction, bytes, signer.address))
  expectedWire = Buffer.from(bytes).toString('base64')
  expectedSignature = verified.signature
  assert.equal(await bankingRuntime.runPromise(broadcastTransfer(verified.wire)), expectedSignature)
  assert.equal(await bankingRuntime.runPromise(watchTransfer(verified.signature)), 'confirmed')
  assert.deepEqual(calls, ['getAccountInfo', 'getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction', 'sendTransaction', 'getSignatureStatuses'])
})

test('fund instruction encodes the Anchor discriminator, accounts, and args', async () => {
  const { programAddress } = await import('./solana.ts')
  const market = address('FkfuwULdpNH9K3yRKksmr8BscxrQdmpPUDMcnPTNfuue')
  const loan = address('AgHJGZQCAM7rkGxz3wk5Pd3TCMLcFWv3q6yAnBss8yaa')
  const instruction = buildFundInstruction({
    lender: payer,
    borrower: recipient,
    market,
    loan,
    loanId: 1764720000000n,
    principal: 50_000_000n,
    totalDue: 55_000_000n,
    dueAt: 1_800_000_000n,
  })
  assert.equal(instruction.programAddress, programAddress)
  assert.deepEqual(instruction.accounts, [
    { address: payer, role: AccountRole.WRITABLE_SIGNER },
    { address: recipient, role: AccountRole.WRITABLE_SIGNER },
    { address: market, role: AccountRole.READONLY },
    { address: loan, role: AccountRole.WRITABLE },
    { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
  ])
  // Discriminator sha256("global:fund_loan")[:8], then loan_id, principal and
  // total_due as u64 LE and due_at as i64 LE. Same bytes the devnet pilot sends.
  const expected = Buffer.alloc(40)
  expected.set([50, 221, 51, 13, 3, 142, 116, 215])
  expected.writeBigUInt64LE(1764720000000n, 8)
  expected.writeBigUInt64LE(50_000_000n, 16)
  expected.writeBigUInt64LE(55_000_000n, 24)
  expected.writeBigInt64LE(1_800_000_000n, 32)
  assert.deepEqual(Buffer.from(instruction.data), expected)
})

test('market and loan PDAs match the program seeds', async () => {
  // Expected values computed with @solana/web3.js findProgramAddressSync, an
  // independent implementation of the same seeds in lib.rs.
  const market = await deriveMarketAddress(payer)
  assert.equal(market, 'FkfuwULdpNH9K3yRKksmr8BscxrQdmpPUDMcnPTNfuue')
  const loan = await deriveLoanAddress(market, loanAddress, 1764720000000n)
  assert.equal(loan, 'AgHJGZQCAM7rkGxz3wk5Pd3TCMLcFWv3q6yAnBss8yaa')
})

test('market lookup decodes authority, limits, and paused flag', () => {
  const data = Buffer.alloc(46)
  data.set([219, 190, 213, 55, 0, 227, 198, 154])
  data.set(getAddressEncoder().encode(payer), 8)
  data.writeUInt16LE(5000, 40)
  data.writeUInt16LE(7500, 42)
  data[44] = 255
  data[45] = 1
  assert.deepEqual(decodeMarket(data), {
    authority: payer,
    maxLoanToValueBps: 5000,
    liquidationThresholdBps: 7500,
    paused: true,
  })
  data[45] = 0
  assert.equal(decodeMarket(data)?.paused, false)
  data[0] = 0
  assert.equal(decodeMarket(data), null)
})

test('fund flow checks the market, rejects a taken loan number, and needs both signatures', async (context) => {
  const { bankingRuntime, broadcastTransfer, prepareFund, programAddress, watchTransfer } = await import('./solana.ts')
  const lender = await generateKeyPairSigner()
  const borrower = await generateKeyPairSigner()
  const marketAddress = await deriveMarketAddress(lender.address)
  const loanId = 1764720000000n
  const fundedLoanAddress = await deriveLoanAddress(marketAddress, borrower.address, loanId)
  const marketData = Buffer.alloc(46)
  marketData.set([219, 190, 213, 55, 0, 227, 198, 154])
  marketData.set(getAddressEncoder().encode(lender.address), 8)
  marketData.writeUInt16LE(5000, 40)
  marketData.writeUInt16LE(7500, 42)
  marketData[44] = 255
  marketData[45] = 0
  const loanData = Buffer.alloc(153)
  loanData.set([20, 195, 70, 117, 165, 227, 182, 1])
  loanData.set(getAddressEncoder().encode(marketAddress), 8)
  loanData.set(getAddressEncoder().encode(lender.address), 40)
  loanData.set(getAddressEncoder().encode(borrower.address), 72)
  loanData.writeBigUInt64LE(loanId, 104)
  loanData.writeBigUInt64LE(50_000_000n, 112)
  loanData.writeBigUInt64LE(55_000_000n, 120)
  loanData.writeBigInt64LE(1893456000n, 128)
  loanData.writeBigUInt64LE(55_000_000n, 136)
  const calls: string[] = []
  let marketExists = true
  let loanExists = false
  let rejectSimulation = false
  let expectedWire: string | undefined
  let expectedSignature: string | undefined
  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://api.devnet.solana.com')
    const { id, method, params } = JSON.parse(String(init?.body))
    calls.push(method)
    let result: unknown
    switch (method) {
      case 'getAccountInfo': {
        if (params[0] === marketAddress) {
          result = { context: { slot: 1 }, value: marketExists
            ? { data: [marketData.toString('base64'), 'base64'], owner: programAddress, executable: false }
            : null }
        } else if (params[0] === fundedLoanAddress) {
          result = { context: { slot: 1 }, value: loanExists
            ? { data: [loanData.toString('base64'), 'base64'], owner: programAddress, executable: false }
            : null }
        } else {
          throw new Error(`Unexpected account ${params[0]}`)
        }
        break
      }
      case 'getLatestBlockhash':
        result = { context: { slot: 1 }, value: { blockhash: payer, lastValidBlockHeight: 200 } }
        break
      case 'getFeeForMessage':
        result = { context: { slot: 1 }, value: 5000 }
        break
      case 'simulateTransaction':
        assert.equal(params[1].sigVerify, false)
        result = { context: { slot: 1 }, value: { err: rejectSimulation ? 'InstructionError' : null, logs: [] } }
        break
      case 'sendTransaction':
        assert.equal(params[0], expectedWire)
        result = expectedSignature
        break
      case 'getSignatureStatuses':
        assert.deepEqual(params[0], [expectedSignature])
        result = { context: { slot: 1 }, value: [{ slot: 1, confirmationStatus: 'confirmed', err: null }] }
        break
      default:
        throw new Error(`Unexpected RPC method ${method}`)
    }
    return Response.json({ jsonrpc: '2.0', id, result })
  })

  const input = {
    borrower: borrower.address,
    principal: '0.05',
    totalDue: '0.055',
    dueAt: '2030-01-01',
    loanId: loanId.toString(),
  }
  const prepare = (override: Record<string, unknown> = {}) =>
    bankingRuntime.runPromise(Effect.result(prepareFund({ ...input, ...override }, lender.address)))

  // A self-loan never reaches the network.
  calls.length = 0
  const selfLoan = await bankingRuntime.runPromise(Effect.result(
    prepareFund({ ...input, borrower: lender.address }, lender.address),
  ))
  assert.equal(selfLoan._tag, 'Failure')
  assert.match(selfLoan.failure.message, /different wallet/)
  assert.deepEqual(calls, [])

  // Total due below principal, and a past due date, are rejected up front.
  for (const override of [{ totalDue: '0.04' }, { dueAt: '2000-01-01' }]) {
    calls.length = 0
    const badTerms = await prepare(override)
    assert.equal(badTerms._tag, 'Failure')
    assert.deepEqual(calls, [])
  }

  // No market for this lender: only the market read happens.
  calls.length = 0
  marketExists = false
  const noMarket = await prepare()
  assert.equal(noMarket._tag, 'Failure')
  assert.match(noMarket.failure.message, /No Ravfia market/)
  assert.deepEqual(calls, ['getAccountInfo'])

  // A paused market is rejected after the market read.
  calls.length = 0
  marketExists = true
  marketData[45] = 1
  const paused = await prepare()
  assert.equal(paused._tag, 'Failure')
  assert.match(paused.failure.message, /paused/)
  assert.deepEqual(calls, ['getAccountInfo'])
  marketData[45] = 0

  // A taken loan number is rejected after the market and loan reads.
  calls.length = 0
  loanExists = true
  const taken = await prepare()
  assert.equal(taken._tag, 'Failure')
  assert.match(taken.failure.message, /already exists/)
  assert.deepEqual(calls, ['getAccountInfo', 'getAccountInfo'])
  loanExists = false

  // A failed simulation reports the likely causes, not a retry.
  calls.length = 0
  rejectSimulation = true
  const stale = await prepare()
  assert.equal(stale._tag, 'Failure')
  assert.match(stale.failure.message, /did not pass Devnet’s checks/)
  assert.deepEqual(calls, ['getAccountInfo', 'getAccountInfo', 'getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction'])

  rejectSimulation = false
  calls.length = 0
  const prepared = await prepare()
  assert.equal(prepared._tag, 'Success')
  if (prepared._tag !== 'Success') return
  assert.equal(prepared.success.principal, 50_000_000n)
  assert.equal(prepared.success.totalDue, 55_000_000n)
  assert.equal(prepared.success.dueAt, 1893456000n)
  assert.equal(prepared.success.loanId, loanId)
  assert.equal(prepared.success.lender, lender.address)
  assert.equal(prepared.success.borrower, borrower.address)
  assert.equal(prepared.success.market, marketAddress)
  assert.equal(prepared.success.loan, fundedLoanAddress)
  assert.equal(prepared.success.fee, 5000n)

  // The lender signs first; a lender-only signature is not enough. Wallets
  // sign one side at a time without requiring the other signature yet, so
  // the test uses partiallySignTransaction the same way.
  const lenderSigned = await partiallySignTransaction([lender.keyPair], prepared.success.transaction)
  const partialBytes = Uint8Array.from(getTransactionEncoder().encode(lenderSigned))
  assert.equal((await Effect.runPromise(Effect.result(
    verifySignedFundTransaction(prepared.success.transaction, partialBytes, lender.address, borrower.address),
  )))._tag, 'Failure')

  // The borrower signs the same transaction, then it verifies, broadcasts,
  // and confirms as one transaction.
  const fullySigned = await partiallySignTransaction(
    [borrower.keyPair],
    getTransactionDecoder().decode(partialBytes),
  )
  const bytes = Uint8Array.from(getTransactionEncoder().encode(fullySigned))
  const verified = await Effect.runPromise(verifySignedFundTransaction(
    prepared.success.transaction, bytes, lender.address, borrower.address,
  ))
  expectedWire = Buffer.from(bytes).toString('base64')
  expectedSignature = verified.signature
  assert.equal(await bankingRuntime.runPromise(broadcastTransfer(verified.wire)), expectedSignature)
  assert.equal(await bankingRuntime.runPromise(watchTransfer(verified.signature)), 'confirmed')
  assert.deepEqual(calls, ['getAccountInfo', 'getAccountInfo', 'getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction', 'sendTransaction', 'getSignatureStatuses'])
})
