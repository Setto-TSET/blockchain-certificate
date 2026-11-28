/** Browser wallet (MetaMask and other EIP-1193 wallets) helpers for topping up the system wallet on Sepolia. */
export const SEPOLIA_CHAIN_ID = '0xaa36a7' // 11155111

type Eip1193 = { request(args: { method: string; params?: unknown[] }): Promise<unknown> }
export function browserWallet(): Eip1193 | null {
  const w = window as unknown as { ethereum?: Eip1193 }
  return w.ethereum ?? null
}

/** "0.05" → wei as 0x-hex, exact (no float maths). Returns null for anything that is not a positive decimal with ≤ 18 places. */
export function ethToWeiHex(amount: string): string | null {
  const m = /^(\d+)(?:\.(\d{1,18}))?$/.exec(amount.trim())
  if (!m) return null
  const wei = BigInt(m[1]!) * 10n ** 18n + BigInt((m[2] ?? '').padEnd(18, '0') || '0')
  return wei > 0n ? `0x${wei.toString(16)}` : null
}

/** Wallet error → message code (user rejected, wrong network, no funds…), never the raw wallet text. */
export function walletErrorCode(e: unknown): string {
  const code = typeof e === 'object' && e !== null ? (e as { code?: number }).code : undefined
  const msg = typeof e === 'object' && e !== null ? String((e as { message?: string }).message ?? '') : ''
  if (code === 4001) return 'wallet_rejected'
  if (/insufficient funds/i.test(msg)) return 'wallet_insufficient'
  return 'wallet_failed'
}

/** Connect, make sure the wallet is on Sepolia (adding it if missing), then send `amount` ETH to `to`. Returns the tx hash. */
export async function sendSepoliaEth(to: string, amount: string): Promise<{ ok: true; hash: string } | { ok: false; code: string }> {
  const eth = browserWallet()
  if (!eth) return { ok: false, code: 'wallet_missing' }
  const value = ethToWeiHex(amount)
  if (!value) return { ok: false, code: 'wallet_amount_invalid' }
  try {
    const [from] = (await eth.request({ method: 'eth_requestAccounts' })) as string[]
    if (!from) return { ok: false, code: 'wallet_rejected' }
    try {
      await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: SEPOLIA_CHAIN_ID }] })
    } catch (e) {
      if ((e as { code?: number }).code !== 4902) throw e
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [{ chainId: SEPOLIA_CHAIN_ID, chainName: 'Sepolia', nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://rpc.sepolia.org'], blockExplorerUrls: ['https://sepolia.etherscan.io'] }],
      })
    }
    const hash = (await eth.request({ method: 'eth_sendTransaction', params: [{ from, to, value }] })) as string
    return { ok: true, hash }
  } catch (e) {
    return { ok: false, code: walletErrorCode(e) }
  }
}

/** Exact wei from an ether decimal string ("0.000000000008" → 8000000n). Bad input = 0n. */
export function weiOf(eth: string): bigint {
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(eth.trim())
  if (!m) return 0n
  const wei = BigInt(m[2] || '0') * 10n ** 18n + BigInt(((m[3] ?? '') + '0'.repeat(18)).slice(0, 18) || '0')
  return m[1] ? -wei : wei
}

/**
 * Gas fees on Sepolia can be a few wei per gas, far below 0.00000001 ETH — showing them as "0" looks like nothing
 * was paid. Amounts ≥ 0.0001 ETH show in ETH; smaller ones switch to Gwei, then wei, so every non-zero fee is visible.
 */
export function formatGasAmount(eth: string): string {
  const wei = weiOf(eth)
  const abs = wei < 0n ? -wei : wei
  if (abs === 0n) return '0 ETH'
  if (abs >= 10n ** 14n) return `${Number(eth).toLocaleString('th-TH', { maximumFractionDigits: 6 })} ETH`
  if (abs >= 10n ** 6n) return `${(Number(wei) / 1e9).toLocaleString('th-TH', { maximumSignificantDigits: 4 })} Gwei`
  return `${wei.toLocaleString('th-TH')} wei`
}
