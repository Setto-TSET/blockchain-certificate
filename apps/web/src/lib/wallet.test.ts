import { afterEach, describe, expect, it, vi } from 'vitest'
import { ethToWeiHex, sendSepoliaEth } from './wallet'

afterEach(() => { delete (window as unknown as { ethereum?: unknown }).ethereum })

describe('ethToWeiHex', () => {
  it('converts decimals exactly', () => {
    expect(ethToWeiHex('1')).toBe(`0x${(10n ** 18n).toString(16)}`)
    expect(ethToWeiHex('0.05')).toBe(`0x${(5n * 10n ** 16n).toString(16)}`)
    expect(ethToWeiHex('0.000000000000000001')).toBe('0x1')
  })
  it('rejects zero, negatives, text and too many decimals', () => {
    for (const v of ['0', '-1', 'abc', '1e3', '0.0000000000000000001', '']) expect(ethToWeiHex(v)).toBeNull()
  })
})

describe('sendSepoliaEth', () => {
  it('needs a browser wallet', async () => {
    expect(await sendSepoliaEth('0xabc', '0.1')).toEqual({ ok: false, code: 'wallet_missing' })
  })
  it('connects, switches to Sepolia and sends', async () => {
    const request = vi.fn(async ({ method }: { method: string }) => (method === 'eth_requestAccounts' ? ['0xme'] : method === 'eth_sendTransaction' ? '0xhash' : null))
    ;(window as unknown as { ethereum: unknown }).ethereum = { request }
    expect(await sendSepoliaEth('0xsys', '0.05')).toEqual({ ok: true, hash: '0xhash' })
    expect(request).toHaveBeenCalledWith({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0xaa36a7' }] })
    expect(request).toHaveBeenLastCalledWith({ method: 'eth_sendTransaction', params: [{ from: '0xme', to: '0xsys', value: ethToWeiHex('0.05') }] })
  })
  it('maps a rejection to a message code', async () => {
    ;(window as unknown as { ethereum: unknown }).ethereum = { request: vi.fn(async () => { throw Object.assign(new Error('User rejected'), { code: 4001 }) }) }
    expect(await sendSepoliaEth('0xsys', '0.05')).toEqual({ ok: false, code: 'wallet_rejected' })
  })
})

describe('formatGasAmount', () => {
  it('keeps tiny Sepolia fees visible instead of rounding to 0', async () => {
    const { formatGasAmount, weiOf } = await import('./wallet')
    expect(weiOf('0.000000000007996154')).toBe(7996154n)
    expect(formatGasAmount('0.000000000007996154')).toBe('0.007996 Gwei')
    expect(formatGasAmount('0.000000000000000017')).toBe('17 wei')
    expect(formatGasAmount('0.05')).toBe('0.05 ETH')
    expect(formatGasAmount('0.0')).toBe('0 ETH')
  })
})
