import { keccak256, toBytes, type Address } from 'viem';
import { getMarket } from './venue/predera.js';
import { lpShare, reserves } from './venue/pool.js';
import { htsBalance, MIRROR, signer } from './venue/chain.js';
import { impliedP, payoutSkewHbar } from './quoter.js';
import type { Inventory, PoolState } from './types.js';

export async function readPool(marketId: string): Promise<PoolState & { yesToken: Address; noToken: Address }> {
  const m = await getMarket(BigInt(marketId)), r = await reserves(m.yesToken, m.noToken);
  if (!r) throw new Error('no pool for market ' + marketId);
  const share = await lpShare(m.yesToken, m.noToken, signer('maker').account.address);
  return { pair: r.pair, rYes: r.ra, rNo: r.rb, poolP: impliedP(r.ra, r.rb, m.yesPool, m.noPool), yesPool: m.yesPool, noPool: m.noPool, lpShare: share, yesToken: m.yesToken, noToken: m.noToken };
}

/** Wallet tokens plus the maker's share of pool reserves; netHbar is the payout skew between YES and NO. */
export async function readInventory(pool: Awaited<ReturnType<typeof readPool>>): Promise<Inventory> {
  const { accountId } = signer('maker');
  const [wy, wn] = await Promise.all([htsBalance(accountId, pool.yesToken), htsBalance(accountId, pool.noToken)]);
  const yes = wy + BigInt(Math.floor(Number(pool.rYes) * pool.lpShare)), no = wn + BigInt(Math.floor(Number(pool.rNo) * pool.lpShare));
  return { yes, no, netHbar: payoutSkewHbar(yes, no, pool.yesPool, pool.noPool) };
}

const SWAP = keccak256(toBytes('Swap(address,uint256,uint256,uint256,uint256,address)'));
export interface Fill { txHash: string; consensusTs: string; trader: string; yesIn: bigint; noIn: bigint; yesOut: bigint; noOut: bigint; }

/** Swaps on the pool by anyone but the maker, read from the mirror node. These are the fills against the agent's quotes. */
export async function readFills(pair: Address, yesToken: Address, noToken: Address, afterTs: string): Promise<Fill[]> {
  const maker = signer('maker').account.address.toLowerCase();
  const url = `${MIRROR}/api/v1/contracts/${pair}/results/logs?order=asc&limit=100&timestamp=gt:${afterTs}`;
  const r: any = await fetch(url).then(x => x.json());
  const t0 = (await import('./venue/chain.js')).pub.readContract({ address: pair, abi: [{ type: 'function', name: 'token0', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] }] as const, functionName: 'token0' });
  const yesIs0 = (await t0).toLowerCase() === yesToken.toLowerCase(); void noToken;
  const out: Fill[] = [];
  for (const l of r.logs ?? []) {
    if (l.topics?.[0]?.toLowerCase() !== SWAP) continue;
    const to = ('0x' + l.topics[2].slice(26)).toLowerCase(); if (to === maker) continue;
    const d = (l.data as string).slice(2), w = (i: number) => BigInt('0x' + d.slice(i * 64, i * 64 + 64));
    const [a0in, a1in, a0out, a1out] = [w(0), w(1), w(2), w(3)];
    out.push({ txHash: l.transaction_hash, consensusTs: l.timestamp, trader: to, yesIn: yesIs0 ? a0in : a1in, noIn: yesIs0 ? a1in : a0in, yesOut: yesIs0 ? a0out : a1out, noOut: yesIs0 ? a1out : a0out });
  }
  return out;
}
