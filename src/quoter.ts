import type { Estimate, Inventory, Plan, PoolState } from './types.js';

export type Mode = 'live' | 'widened' | 'pulled';
export interface Params {
  baseHalf: number; sigmaK: number; widenSigma: number; pullSigma: number;
  /** largest single action, HBAR of token value moved */
  maxActionHbar: number;
  /** cap on |net payout skew| in HBAR */
  invCapHbar: number;
  /** fraction of liquidity removed when widening, basis points */
  widenBps: number;
}
export const DEFAULTS: Params = {
  baseHalf: Number(process.env.PM_BASE_HALF || 0.015), sigmaK: 0.3, widenSigma: Number(process.env.PM_WIDEN_SIGMA || 0.22), pullSigma: Number(process.env.PM_PULL_SIGMA || 0.32),
  maxActionHbar: Number(process.env.PM_MAX_ACTION_HBAR || 3), invCapHbar: Number(process.env.PM_INV_CAP_HBAR || 6), widenBps: 5000,
};

/** YES probability implied by the pool price, given the market's stake pools (payout per unit is total/side pool). */
export const impliedP = (rYes: bigint, rNo: bigint, yesPool: bigint, noPool: bigint): number => {
  const x = (Number(rNo) / Number(rYes)) * (Number(yesPool) / Number(noPool));
  return x / (1 + x);
};
/** Pool ratio rNo/rYes at which the pool prices YES at probability p. */
export const ratioFor = (p: number, yesPool: bigint, noPool: bigint): number => (p / (1 - p)) * (Number(noPool) / Number(yesPool));

/** Net HBAR payout skew: what the book gains if YES wins minus what it gains if NO wins. */
export const payoutSkewHbar = (yes: bigint, no: bigint, yesPool: bigint, noPool: bigint): number => {
  const T = Number(yesPool + noPool);
  return (Number(yes) * T / Number(yesPool) - Number(no) * T / Number(noPool)) / 2e8;
};

/** Constant-product swap (0.3% fee) that moves the pool to the target ratio. from = the token the agent pays in. */
export function swapToTarget(rYes: bigint, rNo: bigint, targetRatio: number): { from: 'YES' | 'NO'; amountIn: bigint } | null {
  const y = Number(rYes), n = Number(rNo), k = y * n, r = n / y;
  if (targetRatio > r) { const n2 = Math.sqrt(k * targetRatio); return { from: 'NO', amountIn: BigInt(Math.floor((n2 - n) / 0.997)) }; }
  if (targetRatio < r) { const y2 = Math.sqrt(k / targetRatio); return { from: 'YES', amountIn: BigInt(Math.floor((y2 - y) / 0.997)) }; }
  return null;
}

export function plan(est: Estimate, pool: PoolState, inv: Inventory, mode: Mode, prm: Params = DEFAULTS): Plan {
  const reasons: string[] = [];
  const skew = Math.max(-1, Math.min(1, inv.netHbar / prm.invCapHbar));
  const halfParts = { base: prm.baseHalf, uncertainty: prm.sigmaK * est.sigma, inventory: 0.03 * Math.abs(skew) }, half = halfParts.base + halfParts.uncertainty + halfParts.inventory;
  const targetP = Math.max(0.02, Math.min(0.98, est.p - 0.5 * half * skew));
  const base = { marketId: est.marketId, ts: est.ts, estimate: est, pool, inventory: inv, half, halfParts, targetP };
  const hold = (why: string): Plan => ({ ...base, op: 'HOLD', sizeHbar: 0, reasons: [...reasons, why] });

  if (est.sigma >= prm.pullSigma) {
    if (mode === 'pulled') return hold(`sigma ${est.sigma.toFixed(3)} still above pull threshold ${prm.pullSigma}: quotes stay pulled`);
    return { ...base, op: 'PULL', sizeHbar: 0, depthBps: 10000, reasons: [`sigma ${est.sigma.toFixed(3)} >= pull threshold ${prm.pullSigma}: the estimate is too uncertain to quote`] };
  }
  if (mode === 'pulled') {
    if (est.sigma < prm.widenSigma) return { ...base, op: 'RESTORE', sizeHbar: 0, depthBps: 8000, reasons: [`sigma ${est.sigma.toFixed(3)} back under ${prm.widenSigma}: re-quote, 20% of tokens kept as working inventory for re-pricing`] };
    return hold(`pulled, sigma ${est.sigma.toFixed(3)} not yet calm`);
  }
  if (est.sigma >= prm.widenSigma && mode === 'live') return { ...base, op: 'WIDEN', sizeHbar: 0, depthBps: prm.widenBps, reasons: [`sigma ${est.sigma.toFixed(3)} >= widen threshold ${prm.widenSigma}: depth cut by ${prm.widenBps / 100}%`] };
  if (mode === 'widened' && est.sigma < prm.widenSigma * 0.8) return { ...base, op: 'RESTORE', sizeHbar: 0, depthBps: prm.widenBps, reasons: [`sigma ${est.sigma.toFixed(3)} back under ${(prm.widenSigma * 0.8).toFixed(3)}: depth restored`] };

  const gap = pool.poolP - targetP;
  if (Math.abs(gap) <= half) return hold(`pool ${pool.poolP.toFixed(3)} is within ${half.toFixed(3)} of target ${targetP.toFixed(3)}`);
  const s = swapToTarget(pool.rYes, pool.rNo, ratioFor(targetP, pool.yesPool, pool.noPool));
  if (!s || s.amountIn <= 0n) return hold('no swap needed');
  const T = Number(pool.yesPool + pool.noPool), unitHbar = (s.from === 'YES' ? T / Number(pool.yesPool) * est.p : T / Number(pool.noPool) * (1 - est.p)) / 1e8;
  let amt = Number(s.amountIn), sizeHbar = amt * unitHbar;
  if (sizeHbar > prm.maxActionHbar) { amt = Math.floor(amt * prm.maxActionHbar / sizeHbar); sizeHbar = prm.maxActionHbar; reasons.push(`move clipped to ${prm.maxActionHbar} HBAR per action`); }
  // paying YES in lowers YES inventory, paying NO in lowers NO inventory
  const after = inv.netHbar + (s.from === 'NO' ? 1 : -1) * (amt * (T / Number(s.from === 'NO' ? pool.noPool : pool.yesPool))) / 2e8;
  if (Math.abs(after) > prm.invCapHbar && Math.abs(after) > Math.abs(inv.netHbar)) return hold(`inventory cap: swapping would take net skew to ${after.toFixed(2)} HBAR (cap ${prm.invCapHbar})`);
  return { ...base, op: 'REPRICE', sizeHbar, swap: { from: s.from, amountIn: BigInt(amt) }, reasons: [...reasons, `pool ${pool.poolP.toFixed(3)} vs target ${targetP.toFixed(3)}, outside half-spread ${half.toFixed(3)}`] };
}
