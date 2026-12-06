import type { Address } from 'viem';

export type Op = 'HOLD' | 'REPRICE' | 'WIDEN' | 'PULL' | 'RESTORE';

export interface Headline { title: string; url: string; publishedSec: number; publisher: string; }
export interface NewsLead { title: string; url: string; publisher: string; lean: -1 | 0 | 1; ageHours: number; }
export interface NewsSignal {
  asset: string; ts: number; sinceSec: number; headlines: Headline[];
  /** the headline that carries the most weight in the tilt and event risk */
  lead: NewsLead | null;
  /** 0..1 chance a scheduled or breaking event makes the model price a poor guide */
  eventRisk: number;
  /** -1..1 directional lean of the headlines toward a higher price */
  tilt: number;
  rationale: string;
  payment: X402Payment | null;
}
export interface X402Payment { resource: string; network: string; asset: string; amountAtomic: string; payTo: string; payer: string; txRef: string; explorerUrl: string; settledAt: number; }

export interface PrismRef { question: string; strike: number; expiry: number; odds: number; modelP: number; marketId: string; }

/** Everything the agent believes about one market at one instant. */
export interface Estimate {
  ts: number; marketId: string; asset: string; spot: number; strike: number; expiry: number; sigmaAnn: number;
  pModel: number; pPrism: number | null; prismRef: PrismRef | null; newsShift: number;
  /** final probability YES */
  p: number;
  /** uncertainty band on p: vol uncertainty, venue disagreement, event risk */
  sigma: number;
  /** stated confidence 0..1 and the 80% interval around p */
  confidence: number; pLo: number; pHi: number;
  /** backtested shrink applied to the model probability, with its Brier scores */
  calibration: { k: number; brierRaw: number; brierCalibrated: number; n: number } | null;
  sources: string[];
}

export interface PoolState {
  pair: Address; rYes: bigint; rNo: bigint;
  /** YES probability implied by the pool price */
  poolP: number;
  yesPool: bigint; noPool: bigint;
  /** the maker's LP share, 0..1 */
  lpShare: number;
}

export interface Inventory { yes: bigint; no: bigint; /** HBAR value of net YES minus NO at the agent's own p */ netHbar: number; }

export interface Plan {
  op: Op; marketId: string; ts: number; estimate: Estimate; pool: PoolState; inventory: Inventory;
  half: number; halfParts?: { base: number; uncertainty: number; inventory: number }; targetP: number;
  /** HBAR value of the action, what the caps are applied to */
  sizeHbar: number;
  swap?: { from: 'YES' | 'NO'; amountIn: bigint };
  /** share of the maker's liquidity to remove (WIDEN, PULL) or re-add (RESTORE), basis points */
  depthBps?: number;
  reasons: string[];
}
