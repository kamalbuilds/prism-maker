import 'dotenv/config';
import { x402Client, wrapFetchWithPayment } from '@x402/fetch';
import { ExactHederaScheme } from '@x402/hedera/exact/client';
import { createClientHederaSigner } from '@x402/hedera';
import { decodePaymentResponseHeader } from '@x402/core/http';
import { PrivateKey } from '@hiero-ledger/sdk';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { MIRROR, HASHSCAN } from '../venue/chain.js';
import { operatorAccount, operatorKeyHex } from '../account.js';
import { reduce } from './reduce.js';
import type { NewsSignal, X402Payment } from '../types.js';

export const NEWS_URL = process.env.NEWS_URL || 'http://localhost:4021/news/hbar';
const SPEND = process.env.X402_SPEND_FILE || 'data/x402-spend.json';
const day = () => new Date().toISOString().slice(0, 10);
const ledger = (): Record<string, number> => (existsSync(SPEND) ? JSON.parse(readFileSync(SPEND, 'utf8')) : {});
export const capHbar = () => Number(process.env.X402_DAILY_CAP_HBAR || 2);
export const spentToday = () => ledger()[day()] ?? 0;
const addSpend = (h: number) => { const l = ledger(); l[day()] = +((l[day()] ?? 0) + h).toFixed(6); mkdirSync(dirname(SPEND), { recursive: true }); writeFileSync(SPEND, JSON.stringify(l, null, 1)); };

export type NewsResult = { ok: true; signal: NewsSignal } | { ok: false; reason: 'cap' | 'provider' | 'settlement'; detail: string };

/** Polls the mirror node until the payment transaction reaches consensus and asserts the HBAR transfer payer -> payTo. */
async function verify(txId: string, payer: string, payTo: string, amount: bigint): Promise<string> {
  const id = txId.replace('@', '-').replace(/\.(\d+)$/, '-$1');
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${MIRROR}/api/v1/transactions/${id}`); 
    if (r.ok) {
      const t = ((await r.json()) as any).transactions?.find((x: any) => x.result === 'SUCCESS'); 
      if (t) {
        const ok = t.transfers.some((x: any) => x.account === payTo && BigInt(x.amount) >= amount) && t.transfers.some((x: any) => x.account === payer && BigInt(x.amount) < 0n);
        if (!ok) throw new Error('payment transaction has no transfer payer -> payTo of ' + amount);
        return t.consensus_timestamp;
      }
    }
    await new Promise(r => setTimeout(r, 3000));
  }
  throw new Error('payment transaction never reached consensus: ' + txId);
}

/** Buys the HBAR news bundle over x402 (HBAR on hedera:testnet), verifies settlement on the mirror node, reduces it. */
export async function fetchPaidNews(sinceSec: number): Promise<NewsResult> {
  const { accountId } = await operatorAccount('testnet');
  const probe = await fetch(`${NEWS_URL}?since=${sinceSec}`, { signal: AbortSignal.timeout(20_000) }).catch(e => e as Error);
  if (probe instanceof Error || probe.status !== 402) return { ok: false, reason: 'provider', detail: probe instanceof Error ? probe.message : `expected 402, got ${probe.status}` };
  const need = Number(process.env.NEWS_PRICE_TINYBAR || 5_000_000) / 1e8;
  if (spentToday() + need > capHbar() + 1e-9) return { ok: false, reason: 'cap', detail: `daily x402 cap ${capHbar()} HBAR reached (spent ${spentToday()}, next call ${need})` };
  const signer = createClientHederaSigner(accountId, PrivateKey.fromStringECDSA(operatorKeyHex('testnet').slice(2)) as never, { network: 'hedera:testnet' });
  const pay = wrapFetchWithPayment(fetch, new x402Client().register('hedera:testnet', new ExactHederaScheme(signer)).setSpendControls({ allowedAssets: [{ network: 'hedera:testnet', asset: '0.0.0', maxAmountPerPayment: process.env.X402_MAX_PER_PAYMENT_TINYBAR || '10000000' }] }));
  const res = await pay(`${NEWS_URL}?since=${sinceSec}`, { signal: AbortSignal.timeout(90_000) });
  const prh = res.headers.get('payment-response') || res.headers.get('x-payment-response');
  if (!prh) return { ok: false, reason: 'provider', detail: `paid request returned ${res.status} without a settlement header` };
  const s = decodePaymentResponseHeader(prh);
  if (!s.success || !s.transaction) return { ok: false, reason: 'settlement', detail: `facilitator: ${s.errorReason ?? 'no transaction'}` };
  addSpend(need);
  const body: any = await res.json().catch(() => ({}));
  const payTo = (await fetch(NEWS_URL.replace('/news/hbar', '/health')).then(r => r.json()) as any).payTo as string;
  let cts: string;
  try { cts = await verify(s.transaction, accountId, payTo, BigInt(process.env.NEWS_PRICE_TINYBAR || 5_000_000)); } catch (e) { return { ok: false, reason: 'settlement', detail: (e as Error).message }; }
  const payment: X402Payment = { resource: NEWS_URL, network: 'hedera:testnet', asset: '0.0.0', amountAtomic: process.env.NEWS_PRICE_TINYBAR || '5000000', payTo, payer: accountId, txRef: s.transaction, explorerUrl: `${HASHSCAN}/transaction/${cts}`, settledAt: Math.floor(Date.now() / 1000) };
  return { ok: true, signal: reduce('HBAR', sinceSec, body.headlines ?? [], payment) };
}
