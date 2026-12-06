import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { combine, hourlyCloses, prismReference, realisedVol, spotPrice } from './estimator.js';
import { calibrate, IDENTITY, type Calibration } from './calibration.js';
import { fetchPaidNews } from './news/client.js';
import { judgeConfigured, review } from './judge.js';
import { act, limitsFromEnv, readMode } from './guard.js';
import { log, msgLink, readTopic, topicIdFor } from './hcs.js';
import { readFills, readInventory, readPool } from './market.js';
import { plan as makePlan } from './quoter.js';
import { getMarket } from './venue/predera.js';
import { txLink } from './venue/chain.js';
import { cycleBudgetMs, TimeoutError, withTimeout } from './timeouts.js';
import type { NewsSignal, Plan } from './types.js';

const FILE = process.env.AGENT_STATE_FILE || 'data/agent.json';
interface Saved { calibration?: { at: number; cal: Calibration }; newsMove?: { cycle: number; delta: number; lead: unknown }; lastFillTs: string; lastNewsAt: number; lastNewsSpot: number; news: NewsSignal | null; pending?: { id: string; plan: any }; cycles: number; lastVeto?: { op: string; cycle: number }; lastCap?: number; }
const load = (): Saved => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { lastFillTs: '0', lastNewsAt: 0, lastNewsSpot: 0, news: null, cycles: 0 });
const save = (s: Saved) => { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify(s, null, 1)); };
const ser = (p: Plan) => JSON.parse(JSON.stringify(p, (_, v) => (typeof v === 'bigint' ? { $big: v.toString() } : v)));
const de = (o: any): Plan => JSON.parse(JSON.stringify(o), (_, v) => (v && typeof v === 'object' && '$big' in v ? BigInt(v.$big) : v));

export interface Opts { marketId: string; newsEveryCycles: number; newsSpotMove: number; }

/** One pass: estimate, plan, risk desk, guarded act, log. Returns what happened for the caller to print. */
export async function cycle(o: Opts) {
  const topic = topicIdFor(); if (!topic) throw new Error('HCS_TESTNET_TOPIC_ID missing: run pnpm topic');
  const st = load(), m = await getMarket(BigInt(o.marketId));
  const [spot, vol] = await Promise.all([spotPrice(), realisedVol()]);
  const prism = await prismReference(spot, vol).catch(() => null);
  // the model is re-scored against the last 12 days of hourly closes every hour; its Brier-optimal shrink is applied to every quote
  if (!st.calibration || Date.now() - st.calibration.at > 3600_000) {
    const cal = await hourlyCloses().then(c => calibrate(c)).catch(() => IDENTITY);
    st.calibration = { at: Date.now(), cal };
    if (cal.n) console.log(`[calibration] k=${cal.k} brier raw ${cal.brierRaw.toFixed(4)} calibrated ${cal.brierCalibrated.toFixed(4)} coin flip 0.25 over ${cal.n} scored questions`);
  }
  const cal = st.calibration.cal;

  // news is bought when it is due, or when spot has moved enough that the last headlines may be stale
  const moved = st.lastNewsSpot > 0 && Math.abs(spot / st.lastNewsSpot - 1) >= o.newsSpotMove;
  if (!st.news || st.cycles % o.newsEveryCycles === 0 || moved) {
    const r = await fetchPaidNews(Math.floor(Date.now() / 1000) - 24 * 3600);
    if (r.ok) {
      // what the headlines did to the estimate: the same inputs scored without and with this purchase
      const before = combine(spot, m.strike, m.expiry, vol, prism, st.news, o.marketId, undefined, cal), after = combine(spot, m.strike, m.expiry, vol, prism, r.signal, o.marketId, undefined, cal);
      const delta = { pBefore: before.p, pAfter: after.p, delta: +(after.p - before.p).toFixed(4), sigmaBefore: before.sigma, sigmaAfter: after.sigma, sigmaDelta: +(after.sigma - before.sigma).toFixed(4) };
      st.news = r.signal; st.lastNewsAt = Date.now(); st.lastNewsSpot = spot; st.newsMove = { cycle: st.cycles, delta: delta.delta, lead: r.signal.lead };
      const lead = r.signal.lead, why = lead ? `lead headline (${lead.lean > 0 ? 'bullish' : lead.lean < 0 ? 'bearish' : 'neutral'}, ${lead.ageHours}h old): "${lead.title.slice(0, 140)}"` : 'no headlines';
      const s = await log(topic, { t: 'news', marketId: o.marketId, reason: `${why}. p ${delta.pBefore.toFixed(3)} to ${delta.pAfter.toFixed(3)} (${delta.delta >= 0 ? '+' : ''}${delta.delta.toFixed(3)}), sigma ${delta.sigmaBefore.toFixed(3)} to ${delta.sigmaAfter.toFixed(3)}`, data: { paid: r.signal.payment, tilt: r.signal.tilt, eventRisk: r.signal.eventRisk, lead, ...delta, headlines: r.signal.headlines.slice(0, 6).map(h => h.title), trigger: moved ? 'spot move' : 'schedule' } });
      console.log(`[news] paid ${r.signal.payment?.explorerUrl} | ${why} | dp ${delta.delta} | hcs #${s.sequence}`);
    } else console.warn(`[news] skipped (${r.reason}): ${r.detail}`);
  }

  const est = combine(spot, m.strike, m.expiry, vol, prism, st.news, o.marketId, undefined, cal);
  const pool = await readPool(o.marketId), inv = await readInventory(pool);
  const limits = limitsFromEnv();
  const out: { plan?: Plan; result?: string } = {};

  // fills first: anyone but the maker trading against the quotes
  for (const f of await readFills(pool.pair, pool.yesToken, pool.noToken, st.lastFillTs)) {
    const s = await log(topic, { t: 'fill', marketId: o.marketId, reason: `${f.noIn > 0n ? 'NO in, YES out' : 'YES in, NO out'} against the pool`, data: { tx: f.txHash, hashscan: txLink(f.txHash), trader: f.trader, stakePools: { yes: pool.yesPool, no: pool.noPool }, yesIn: f.yesIn, noIn: f.noIn, yesOut: f.yesOut, noOut: f.noOut, poolP: pool.poolP, p: est.p } });
    st.lastFillTs = f.consensusTs; console.log(`[fill] ${txLink(f.txHash)} hcs #${s.sequence}`);
  }

  let pl: Plan; let approvalId: string | undefined;
  if (st.pending) { pl = de(st.pending.plan); approvalId = st.pending.id; } else pl = makePlan(est, pool, inv, readMode(o.marketId));
  out.plan = pl;
  console.log(`[cycle ${st.cycles}] p=${est.p.toFixed(3)} sigma=${est.sigma.toFixed(3)} pool=${pool.poolP.toFixed(3)} half=${pl.half.toFixed(3)} inv=${inv.netHbar.toFixed(2)}HBAR -> ${pl.op}${pl.sizeHbar ? ' ' + pl.sizeHbar.toFixed(2) + ' HBAR' : ''}`);

  const trigger = st.newsMove && st.cycles - st.newsMove.cycle <= 1 && Math.abs(st.newsMove.delta) >= 0.005 ? { newsTrigger: { delta: st.newsMove.delta, lead: st.newsMove.lead } } : {};
  const nt: any = (trigger as any).newsTrigger, whyNews = nt ? `; prompted by news: p moved ${nt.delta >= 0 ? '+' : ''}${Number(nt.delta).toFixed(3)} after "${String(nt.lead?.title ?? '').slice(0, 120)}"` : '';
  const base = { marketId: o.marketId, data: { ...trigger, estimate: { p: est.p, sigma: est.sigma, confidence: est.confidence, pLo: est.pLo, pHi: est.pHi, pModel: est.pModel, prism: est.pPrism, newsShift: est.newsShift, spot, strike: m.strike, vol, calibration: est.calibration, prismRef: est.prismRef, prismWeightShift: est.prismRef ? 0.3 * (est.prismRef.odds - est.prismRef.modelP) : 0, pPriorToNews: est.p - est.newsShift }, halfParts: pl.halfParts, pool: { p: pool.poolP, rYes: pool.rYes, rNo: pool.rNo, lpShare: pool.lpShare }, inventoryHbar: inv.netHbar, half: pl.half, targetP: pl.targetP } };
  if (pl.op === 'HOLD') {
    const capped = pl.reasons.some(r => r.startsWith('inventory cap'));
    if (capped && !(st.lastCap !== undefined && st.cycles - st.lastCap < 5)) { st.lastCap = st.cycles; const s = await log(topic, { t: 'refusal', reason: pl.reasons.join('; '), ...base }); console.log(`[refusal] ${pl.reasons.join('; ')} | hcs #${s.sequence}`); }
    else if (st.cycles % 2 === 0) await log(topic, { t: 'estimate', reason: `p ${est.p.toFixed(3)} (80% interval ${est.pLo.toFixed(3)} to ${est.pHi.toFixed(3)}, confidence ${(est.confidence * 100).toFixed(0)}%), half-spread ${pl.half.toFixed(3)}; ${pl.reasons.join('; ')}`, ...base });
  } else {
    let verdict: { verdict: string; rationale: string; sha256: string; model: string } | null = null;
    if (!st.pending && judgeConfigured()) {
      try { verdict = await review(pl, st.news); } catch (e) { verdict = { verdict: 'veto', rationale: 'risk desk unreachable, vetoed: ' + (e as Error).message.slice(0, 100), sha256: '', model: 'none' }; }
    }
    if (verdict?.verdict === 'veto') {
      // the same op vetoed again within five cycles is the same refusal: one log entry, not one per tick
      if (st.lastVeto?.op === pl.op && st.cycles - st.lastVeto.cycle < 5) { console.log(`[veto repeated] ${pl.op}`); out.result = 'veto'; st.cycles++; save(st); return out; }
      st.lastVeto = { op: pl.op, cycle: st.cycles };
      const s = await log(topic, { t: 'veto', reason: verdict.rationale, ...base, data: { ...base.data, proposed: { op: pl.op, sizeHbar: pl.sizeHbar, payIn: pl.swap?.from }, risk: verdict } });
      console.log(`[veto] ${verdict.rationale} | hcs #${s.sequence}`); out.result = 'veto';
    } else {
      const r = await act(pl, limits, approvalId);
      if (r.status === 'executed' && r.outcome) {
        const t = pl.op === 'REPRICE' ? 'quote' : pl.op === 'RESTORE' ? 'restore' : pl.op === 'WIDEN' ? 'widen' : 'pull';
        const s = await log(topic, { t, reason: pl.reasons.join('; ') + whyNews, ...base, data: { ...base.data, op: pl.op, sizeHbar: pl.sizeHbar, tx: r.outcome.txHash, hashscan: txLink(r.outcome.txHash), poolPBefore: r.outcome.poolPBefore, poolPAfter: r.outcome.poolPAfter, risk: verdict ?? undefined, approvalId } });
        console.log(`[${t}] ${pl.op} ${txLink(r.outcome.txHash)} pool ${r.outcome.poolPBefore.toFixed(3)} -> ${r.outcome.poolPAfter.toFixed(3)} | hcs #${s.sequence}`);
        delete st.pending; out.result = r.status;
      } else {
        const s = await log(topic, { t: r.status === 'pending_approval' ? 'approval' : 'refusal', reason: r.reason + whyNews, ...base, data: { ...base.data, op: pl.op, sizeHbar: pl.sizeHbar, status: r.status, approvalId: r.approvalId, risk: verdict ?? undefined } });
        console.log(`[${r.status}] ${r.reason} | hcs #${s.sequence}`);
        if (r.status === 'pending_approval') st.pending = { id: r.approvalId!, plan: ser(pl) }; else delete st.pending;
        out.result = r.status;
      }
    }
  }
  st.cycles++; save(st);
  return out;
}

/** A cycle that outlives its budget has hung on a call nothing bounds: exit non-zero so the supervisor restarts the process. */
export async function run(o: Opts, intervalSec: number, maxCycles = Infinity, step: (o: Opts) => Promise<unknown> = cycle) {
  const topic = topicIdFor(); if (topic) {
    const { DEFAULTS } = await import('./quoter.js'), { capHbar } = await import('./news/client.js');
    const s = await log(topic, { t: 'boot', marketId: o.marketId, reason: 'agent started with these limits', data: { limits: limitsFromEnv(), quote: { baseHalf: DEFAULTS.baseHalf, sigmaK: DEFAULTS.sigmaK, widenSigma: DEFAULTS.widenSigma, pullSigma: DEFAULTS.pullSigma, widenBps: DEFAULTS.widenBps }, x402: { dailyCapHbar: capHbar(), perPaymentCapTinybar: process.env.X402_MAX_PER_PAYMENT_TINYBAR || '10000000', priceTinybar: process.env.NEWS_PRICE_TINYBAR || '5000000' }, riskDesk: process.env.LLM_MODEL || 'anthropic/claude-haiku-4.5' } });
    console.log('[boot] limits logged to hcs #' + s.sequence);
  }
  for (let i = 0; i < maxCycles; i++) {
    try { await withTimeout(step(o), cycleBudgetMs(), 'cycle'); } catch (e) {
      if (e instanceof TimeoutError) { console.error('[watchdog] ' + e.message + ', exiting for restart'); process.exit(1); }
      console.error('[cycle error]', (e as Error).message);
    }
    if (i + 1 < maxCycles) await new Promise(r => setTimeout(r, intervalSec * 1000));
  }
}
export { msgLink, readTopic };
