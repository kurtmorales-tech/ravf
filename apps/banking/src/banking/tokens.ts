import {
  address, createSolanaRpc, getAddressDecoder, getBase64Encoder, mainnet,
} from '@solana/kit'
import type { Address } from '@solana/kit'

export const MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
export const TOKEN_2022_PROGRAM = address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
export const tokenDefinitions = {
  RVCN: {
    address: address('RavyJd7ebNizqH7qnga7a89uRVh4p4LsJ4x4ynifpHD'),
    publishedSupply: '1,000,000',
    publishedDecimals: 6,
  },
  RFCN: {
    address: address('257s5U9CnPXDFUbZEbc1YHWis6Ef5yCEpDRpE7iLGmCw'),
    publishedSupply: '1,000,000,000',
    publishedDecimals: 9,
  },
} as const
export type TokenSymbol = keyof typeof tokenDefinitions
export const tokenSymbols = Object.keys(tokenDefinitions) as TokenSymbol[]

export function tokenExplorerUrl(mint: string) {
  return `https://explorer.solana.com/address/${encodeURIComponent(mint)}?cluster=mainnet-beta`
}

export function tokenTransactionUrl(signature: string) {
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=mainnet-beta`
}

export function formatTokenAmount(supply: bigint, decimals: number) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255 || supply < 0n) {
    throw new Error('Invalid token amount.')
  }
  const digits = supply.toString().padStart(decimals + 1, '0')
  const whole = decimals ? digits.slice(0, -decimals) : digits
  const fraction = decimals ? digits.slice(-decimals).replace(/0+$/, '') : ''
  return BigInt(whole).toLocaleString('en-US') + (fraction ? `.${fraction}` : '')
}

function readAuthority(data: DataView, bytes: Uint8Array, offset: number): Address | null {
  const option = data.getUint32(offset, true)
  if (option === 0) return null
  if (option !== 1) throw new Error('The mint contains an invalid authority field.')
  return getAddressDecoder().decode(bytes.subarray(offset + 4, offset + 36))
}

/** Token-2022 uses the 82-byte SPL mint layout, followed by optional TLV extensions. */
export function decodeMint(bytes: Uint8Array) {
  if (bytes.length !== 82 && (bytes.length < 166 || bytes.length === 355)) {
    throw new Error('This account does not have a valid mint layout.')
  }
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes[45] !== 1) throw new Error('The token mint is not initialized.')
  const extensionTypes: number[] = []
  if (bytes.length > 82) {
    if (bytes[165] !== 1 || bytes.subarray(82, 165).some(byte => byte !== 0)) {
      throw new Error('This account is not a Token-2022 mint.')
    }
    let offset = 166
    while (offset < bytes.length) {
      if (bytes.subarray(offset).every(byte => byte === 0)) break
      if (offset + 4 > bytes.length) throw new Error('The mint extension data is incomplete.')
      const type = data.getUint16(offset, true)
      const length = data.getUint16(offset + 2, true)
      if (type === 0 || offset + 4 + length > bytes.length || extensionTypes.includes(type)) {
        throw new Error('The mint extension data is invalid.')
      }
      extensionTypes.push(type)
      offset += 4 + length
    }
  }
  const supply = data.getBigUint64(36, true)
  return {
    rawSupply: supply.toString(),
    supply: formatTokenAmount(supply, bytes[44]),
    decimals: bytes[44],
    mintAuthority: readAuthority(data, bytes, 0),
    freezeAuthority: readAuthority(data, bytes, 46),
    extensionTypes,
  }
}

export interface TokenSnapshot extends ReturnType<typeof decodeMint> {
  symbol: TokenSymbol
  address: Address
  slot: string
  observedAt: number
}

export interface MintActivity {
  signature: string
  succeeded: boolean
  time: number | null
  slot: string
}

const rpcUrl = import.meta.env?.VITE_SOLANA_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com'

export function createTokenReader(endpoint = rpcUrl) {
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Configure an HTTPS mainnet endpoint.')
  }
  const rpc = createSolanaRpc(mainnet(url.toString()))
  return {
    async snapshot(symbol: TokenSymbol, abortSignal: AbortSignal): Promise<TokenSnapshot> {
      const genesis = await rpc.getGenesisHash().send({ abortSignal })
      if (genesis !== MAINNET_GENESIS) throw new Error('The endpoint is not connected to Solana mainnet.')
      const mint = tokenDefinitions[symbol].address
      const account = await rpc.getAccountInfo(mint, { commitment: 'finalized', encoding: 'base64' }).send({ abortSignal })
      if (!account.value) throw new Error('This mint could not be found on mainnet.')
      if (account.value.owner !== TOKEN_2022_PROGRAM || account.value.executable) {
        throw new Error('This address is not owned by the Token-2022 program.')
      }
      const decoded = decodeMint(Uint8Array.from(getBase64Encoder().encode(account.value.data[0])))
      return {
        ...decoded, symbol, address: mint,
        slot: account.context.slot.toString(), observedAt: Date.now(),
      }
    },
    async activity(symbol: TokenSymbol, abortSignal: AbortSignal): Promise<MintActivity[]> {
      const records = await rpc.getSignaturesForAddress(tokenDefinitions[symbol].address, {
        commitment: 'finalized', limit: 12,
      }).send({ abortSignal })
      return records.map(record => ({
        signature: record.signature,
        succeeded: record.err === null,
        time: record.blockTime === null ? null : Number(record.blockTime) * 1000,
        slot: record.slot.toString(),
      }))
    },
  }
}

export function snapshotIsFresh(snapshot: TokenSnapshot | undefined, now = Date.now()) {
  return Boolean(snapshot && now >= snapshot.observedAt && now - snapshot.observedAt < 60_000)
}
