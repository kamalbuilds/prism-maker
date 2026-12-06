import { AbstractPolicy, AgentMode, BaseTool, type Context } from '@hashgraph/hedera-agent-kit';
import { Client } from '@hiero-ledger/sdk';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import type { Address } from 'viem';
import { approvedOnChain, consume, get, isApproved, request } from './approvals.js';
import { pullLiquidity, addLiquidity, swap, ROUTER, reserves } from './venue/pool.js';
import { getMarket } from './venue/predera.js';
import { htsBalance, signer } from './venue/chain.js';
import { impliedP, type Mode } from './quoter.js';
import type { Plan } from './types.js';

const LEDGER = process.env.LEDGER_FILE || 'data/day-ledger.json';
const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const readLedger = (): Record<string, number> => (existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {});
export const spentToday = () => readLedger()[dayKey()] ?? 0;
const addSpend = (h: number) => { const l = readLedger(); l[dayKey()] = +((l[dayKey()] ?? 0) + h).toFixed(6); mkdirSync(dirname(LEDGER), { recursive: true }); writeFileSync(LEDGER, JSON.stringify(l, null, 1)); };

const STATE = process.env.STATE_FILE || 'data/state.json';
export const readMode = (marketId: string): Mode => (existsSync(STATE) ? (JSON.parse(readFileSync(STATE, 'utf8'))[marketId] ?? 'live') : 'live');
export const writeMode = (marketId: string, m: Mode) => { const s = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}; s[marketId] = m; mkdirSync(dirname(STATE), { recursive: true }); writeFileSync(STATE, JSON.stringify(s, null, 1)); };

export interface Limits { perActionCapHbar: number; dailyCapHbar: number; approvalAboveHbar: number; invCapHbar: number; }
export const limitsFromEnv = (): Limits => ({
  perActionCapHbar: Number(process.env.PM_PER_ACTION_CAP_HBAR || 3), dailyCapHbar: Number(process.env.PM_DAILY_CAP_HBAR || 30),
  approvalAboveHbar: Number(process.env.PM_APPROVAL_ABOVE_HBAR || 2), invCapHbar: Number(process.env.PM_INV_CAP_HBAR || 6),
});

const params = z.object({
  op: z.enum(['REPRICE', 'WIDEN', 'PULL', 'RESTORE']), marketId: z.string(), sizeHbar: z.number().min(0),
  from: z.enum(['YES', 'NO']).optional(), amountIn: z.string().optional(), depthBps: z.number().optional(),
  approvalId: z.string().optional(), ts: z.number(),
});
type P = z.infer<typeof params>;
interface Norm extends P { targetContract: string; }

/**
 * Enforced in code at the Agent Kit post-normalisation stage, so no prompt can talk past it: the target must be the
 * SaucerSwap router or this market's pool, per-action and daily caps apply, and anything above the approval
 * threshold needs an owner approval bound to that exact market, action, size and decision time.
 */
export class PrismMakerPolicy extends AbstractPolicy {
  name = 'PrismMakerPolicy';
  description = 'router and market pool only, per-action and daily HBAR caps, owner approval above threshold';
  relevantTools = ['prism_quote'];
  lastBlock: string | null = null;
  constructor(private limits: Limits, private allowed: string[]) { super(); }
  protected shouldBlockPostParamsNormalization(p: { normalisedParams: Norm }): boolean {
    const n = p.normalisedParams, L = this.limits;
    const block = (why: string) => { this.lastBlock = why; return true; };
    this.lastBlock = null;
    if (!this.allowed.some(a => a.toLowerCase() === n.targetContract.toLowerCase())) return block('target contract is not in the allow-list');
    if (n.sizeHbar > L.perActionCapHbar + 1e-9) return block(`per-action cap ${L.perActionCapHbar} HBAR exceeded`);
    if (spentToday() + n.sizeHbar > L.dailyCapHbar + 1e-9) return block(`daily cap ${L.dailyCapHbar} HBAR exceeded`);
    if (n.sizeHbar > L.approvalAboveHbar && !isApproved(n.approvalId, { marketId: n.marketId, op: n.op, sizeHbar: n.sizeHbar, ts: n.ts })) return block('above approval threshold: waiting for owner approval');
    return false;
  }
}

export interface Outcome { op: string; txHash: string; reservesBefore: { yes: string; no: string }; reservesAfter: { yes: string; no: string }; poolPBefore: number; poolPAfter: number; settled: boolean; }

async function pair(marketId: string) {
  const m = await getMarket(BigInt(marketId)); const r = await reserves(m.yesToken, m.noToken); if (!r) throw new Error('no pool for market ' + marketId);
  return { m, r, p: impliedP(r.ra, r.rb, m.yesPool, m.noPool) };
}

export class QuoteTool extends BaseTool<P, Norm> {
  method = 'prism_quote';
  name = 'Prism Maker quote action';
  description = 'Reprice, widen, pull or restore the maker liquidity of a Predera YES/NO market pool on SaucerSwap (Hedera testnet)';
  parameters = params;
  outcome: Outcome | null = null;
  async normalizeParams(p: P): Promise<Norm> { return { ...p, targetContract: p.op === 'REPRICE' ? ROUTER : (await pair(p.marketId)).r.pair }; }
  async coreAction(n: Norm) { return n; }
  async secondaryAction(n: Norm, _c: unknown, _ctx: Context) {
    const { m, r, p: before } = await pair(n.marketId), maker = signer('maker');
    let txHash: string;
    if (n.op === 'REPRICE') {
      const from = n.from === 'YES' ? m.yesToken : m.noToken, to = n.from === 'YES' ? m.noToken : m.yesToken;
      txHash = (await swap(from, to, BigInt(n.amountIn!), 100, 'maker')).hash;
    } else if (n.op === 'RESTORE') {
      const y = await htsBalance(maker.accountId, m.yesToken), no = await htsBalance(maker.accountId, m.noToken);
      const bps = BigInt(n.depthBps ?? 10000);
      txHash = await addLiquidity(m.yesToken, m.noToken, y * bps / 10000n, no * bps / 10000n, 'maker');
    } else txHash = await pullLiquidity(m.yesToken, m.noToken, n.depthBps ?? 10000, 'maker');
    // a transaction hash is an accepted request: the post-condition is the pool state it should have produced
    let after = await pair(n.marketId);
    for (let i = 0; i < 20 && after.r.ra === r.ra && after.r.rb === r.rb; i++) { await new Promise(s => setTimeout(s, 2000)); after = await pair(n.marketId); }
    const settled = after.r.ra !== r.ra || after.r.rb !== r.rb;
    this.outcome = { op: n.op, txHash, reservesBefore: { yes: String(r.ra), no: String(r.rb) }, reservesAfter: { yes: String(after.r.ra), no: String(after.r.rb) }, poolPBefore: before, poolPAfter: after.p, settled };
    if (n.op === 'REPRICE') addSpend(n.sizeHbar);
    if (!settled) throw new Error('transaction accepted but pool reserves did not change');
    return { raw: { status: 'SUCCESS', outcome: this.outcome }, humanMessage: n.op + ' settled' };
  }
}

export type ActStatus = 'executed' | 'pending_approval' | 'blocked' | 'failed';
export interface ActResult { status: ActStatus; reason: string; approvalId?: string; outcome?: Outcome; }

/** The only way the agent moves liquidity: caps, then owner approval above the threshold, then the Agent Kit policy hook, then the chain, polled to a changed pool. */
export async function act(pl: Plan, limits: Limits, approvalId?: string): Promise<ActResult> {
  if (pl.op === 'HOLD') throw new Error('act() needs a state-changing plan, got HOLD');
  if (pl.sizeHbar > limits.perActionCapHbar) return { status: 'blocked', reason: `per-action cap ${limits.perActionCapHbar} HBAR exceeded` };
  const bound = { marketId: pl.marketId, op: pl.op, sizeHbar: pl.sizeHbar, ts: pl.ts };
  if (approvalId && get(approvalId)?.status === 'pending') await approvedOnChain(approvalId, bound).catch(e => console.warn('on-chain approval check failed, still pending:', (e as Error).message));
  if (pl.sizeHbar > limits.approvalAboveHbar && !isApproved(approvalId, bound)) {
    const prior = approvalId ? get(approvalId) : undefined, a = prior?.status === 'pending' ? prior : request(bound);
    return { status: 'pending_approval', reason: `${pl.sizeHbar.toFixed(2)} HBAR is above the ${limits.approvalAboveHbar} HBAR approval threshold`, approvalId: a.id };
  }
  const { r } = await pair(pl.marketId);
  const policy = new PrismMakerPolicy(limits, [ROUTER, r.pair]), tool = new QuoteTool();
  const res = await tool.execute(Client.forTestnet(), { mode: AgentMode.AUTONOMOUS, hooks: [policy] } as never, { op: pl.op as P['op'], marketId: pl.marketId, sizeHbar: pl.sizeHbar, from: pl.swap?.from, amountIn: pl.swap?.amountIn?.toString(), depthBps: pl.depthBps, approvalId, ts: pl.ts });
  if (policy.lastBlock) return { status: 'blocked', reason: policy.lastBlock, approvalId };
  if (approvalId && tool.outcome) consume(approvalId);
  if (!tool.outcome?.settled) return { status: 'failed', reason: 'chain execution failed: ' + String((res as any)?.raw?.error ?? (res as any)?.humanMessage ?? 'unknown').split('\n')[0].slice(0, 200), approvalId, outcome: tool.outcome ?? undefined };
  if (pl.op === 'PULL') writeMode(pl.marketId, 'pulled'); else if (pl.op === 'WIDEN') writeMode(pl.marketId, 'widened'); else if (pl.op === 'RESTORE') writeMode(pl.marketId, 'live');
  return { status: 'executed', reason: `${pl.op} settled: pool reserves changed`, approvalId, outcome: tool.outcome };
}
export type { Address };
