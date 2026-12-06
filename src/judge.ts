import 'dotenv/config';
import { createHash } from 'node:crypto';
import type { NewsSignal, Plan } from './types.js';

export interface Review { model: string; verdict: 'agree' | 'veto'; rationale: string; sha256: string }

/** Any OpenAI-compatible endpoint: LLM_BASE_URL + LLM_API_KEY + LLM_MODEL, or OpenRouter with OPENROUTER_API_KEY. */
const cfg = () => ({
  base: (process.env.LLM_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, ''),
  key: process.env.LLM_API_KEY || process.env.OPENROUTER_API_KEY || '',
  model: process.env.LLM_MODEL || 'anthropic/claude-haiku-4.5',
});
export const judgeConfigured = () => { const c = cfg(); return !!(c.key || process.env.LLM_BASE_URL); };

const SYSTEM = `You are the risk desk of Prism Maker, an agent that makes markets in Hedera prediction markets. A quant model estimates the probability p that a price-threshold market resolves YES, then proposes a quote action on the market's YES/NO liquidity pool: REPRICE (move the pool price toward its target), WIDEN (cut depth), PULL (remove all quotes) or RESTORE (add depth back).
You read the estimate with its inputs (spot, strike, time left, realised volatility, the odds a second venue, Prism Market, shows for the same asset, headlines bought over x402), the pool state, the inventory and the proposed action.
Veto when the evidence does not support acting: the news and the model point in opposite directions, the headlines describe an event that makes the volatility estimate stale, the second venue disagrees with the model by more than twice the model's uncertainty sigma (a smaller gap is already folded into p at 30% weight and into sigma, so it is not a reason to veto by itself), the time to expiry is so short that one tick dominates, or anything in the inputs looks stale or inconsistent.
The thresholds (spread, caps, inventory) are already enforced in code: veto for evidence the numbers do not capture, not for restating them. PULL and WIDEN reduce risk and should be agreed unless the inputs are inconsistent.
You can only agree or veto; you can never raise the size or change the side.
Answer with one JSON object and nothing else: {"verdict":"agree"|"veto","rationale":"<at most 2 sentences citing the numbers>"}`;

const brief = (pl: Plan, news: NewsSignal | null) => JSON.stringify({
  market: { id: pl.marketId, asset: pl.estimate.asset, spot: pl.estimate.spot, strike: pl.estimate.strike, hoursLeft: +((pl.estimate.expiry - pl.estimate.ts) / 3600).toFixed(1), realisedVolAnn: +pl.estimate.sigmaAnn.toFixed(2), volMethod: 'exponentially weighted hourly returns, half-life about 23h, so it already reflects the last day of price action' },
  estimate: { pModel: +pl.estimate.pModel.toFixed(3), prismOdds: pl.estimate.pPrism === null ? null : +pl.estimate.pPrism.toFixed(3), prismQuestion: pl.estimate.prismRef?.question ?? null, newsShift: +pl.estimate.newsShift.toFixed(3), p: +pl.estimate.p.toFixed(3), sigma: +pl.estimate.sigma.toFixed(3) },
  pool: { impliedP: +pl.pool.poolP.toFixed(3), halfSpread: +pl.half.toFixed(3), targetP: +pl.targetP.toFixed(3) },
  inventory: { netPayoutSkewHbar: +pl.inventory.netHbar.toFixed(2) },
  proposed: { op: pl.op, sizeHbar: +pl.sizeHbar.toFixed(2), payIn: pl.swap?.from ?? null, depthBps: pl.depthBps ?? null },
  quantReasons: pl.reasons,
  headlines: news ? { eventRisk: news.eventRisk, tilt: news.tilt, items: news.headlines.slice(0, 12).map(h => ({ title: h.title, publisher: h.publisher, publishedSec: h.publishedSec })) } : 'none bought this tick',
});

/** Parses the model's reply; anything that is not a clean agree/veto object is treated as a veto (fail closed). */
export function parseReview(model: string, text: string): Review {
  const m = text.match(/\{[\s\S]*\}/);
  let v: { verdict?: string; rationale?: string } = {};
  try { v = m ? JSON.parse(m[0]) : {}; } catch { /* unparseable: veto below */ }
  const verdict = v.verdict === 'agree' ? 'agree' : 'veto';
  const rationale = (typeof v.rationale === 'string' && v.rationale.trim()) ? v.rationale.trim().replace(/\s*[—–]\s*/g, ', ').replace(/\s--\s/g, ', ').slice(0, 700) : 'unparseable model reply, vetoed: ' + text.slice(0, 120);
  return { model, verdict, rationale, sha256: createHash('sha256').update(text).digest('hex') };
}

/** One model call per state-changing plan. The quant model is a tool the agent reasons over; the model can stop it, never enlarge it. */
export async function review(pl: Plan, news: NewsSignal | null): Promise<Review> {
  const c = cfg();
  const r = await fetch(`${c.base}/chat/completions`, {
    method: 'POST', signal: AbortSignal.timeout(90_000),
    headers: { 'content-type': 'application/json', ...(c.key ? { authorization: `Bearer ${c.key}` } : {}) },
    body: JSON.stringify({ model: c.model, temperature: 0, max_tokens: 1500, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: brief(pl, news) }] }),
  });
  if (!r.ok) throw new Error(`model endpoint ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  return parseReview(c.model, j.choices?.[0]?.message?.content ?? '');
}
