import { getMarket } from '../../src/venue/predera.js';
import { quoteOut, reserves } from '../../src/venue/pool.js';
import { impliedP } from '../../src/quoter.js';
import { crossVenue, prismReference } from '../../src/estimator.js';
import { msgLink, readTopic, topicIdFor } from '../../src/hcs.js';
import { HASHSCAN } from '../../src/venue/chain.js';
import { json } from './http.js';

/** Drops a trailing half sentence and replaces dashes. */
const tidy = (s: string) => { const t = s.replace(/\s*[—–]\s*/g, ', '); if (/[.!?)]$/.test(t) || t.length < 395) return t; const i = t.lastIndexOf('. '); return i > 120 ? t.slice(0, i + 1) : t + '…'; };
const CLIP = 10_000_000n; // 0.1 token, the clip the displayed bid and ask are measured at

/** Public chain state only: pool, quotes at a fixed clip, Prism odds, the HCS log. No keys, nothing private. */
export async function GET(): Promise<Response> {
  const marketId = BigInt(process.env.PM_MARKET_ID || '11'), topic = topicIdFor('testnet') ?? null;
  const m = await getMarket(marketId), r = await reserves(m.yesToken, m.noToken);
  let pool: any = null;
  if (r && r.ra > 1000n) {
    const poolP = impliedP(r.ra, r.rb, m.yesPool, m.noPool), ratio = Number(m.yesPool) / Number(m.noPool);
    const toP = (noPerYes: number) => { const x = noPerYes * ratio; return x / (1 + x); };
    const [buyOut, sellOut] = await Promise.all([quoteOut(CLIP, m.noToken, m.yesToken), quoteOut(CLIP, m.yesToken, m.noToken)]);
    pool = { pair: r.pair, rYes: Number(r.ra) / 1e8, rNo: Number(r.rb) / 1e8, p: poolP, ask: toP(Number(CLIP) / Number(buyOut)), bid: toP(Number(sellOut) / Number(CLIP)), pairUrl: `${HASHSCAN}/contract/${r.pair}` };
  }
  const msgs = topic ? await readTopic(topic, 'testnet') : [];
  const log = msgs.filter(x => !/^(chain execution failed|\{"raw")/.test(x.msg.reason)).map(x => ({ seq: x.sequence, at: x.consensusSec, t: x.msg.t, marketId: x.msg.marketId, reason: tidy(x.msg.reason), link: msgLink(x, 'testnet'), data: x.msg.data ?? null }));
  const est = [...log].reverse().find(x => (x.data as any)?.estimate)?.data as any;
  const prism = await prismReference(est?.estimate?.spot ?? 0.05, est?.estimate?.vol ?? 1).catch(() => null);
  const boot = [...log].reverse().find(x => x.t === 'boot')?.data as any;
  const desc = [...log].reverse();
  const today = new Date().toISOString().slice(0, 10), day = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);
  const quotes = desc.filter(x => x.t === 'quote' && (x.data as any)?.sizeHbar != null);
  const usage = {
    perActionUsedHbar: quotes.length ? Number((quotes[0].data as any).sizeHbar) : 0,
    dailyUsedHbar: quotes.filter(x => day(x.at) === today).reduce((a, x) => a + Number((x.data as any).sizeHbar), 0),
    approvalUsedHbar: Math.max(0, ...desc.filter(x => x.t === 'approval').map(x => Number((x.data as any)?.sizeHbar ?? 0))),
  };
  // a widen is logged as t 'pull' with op WIDEN, so the op is the truth, not the entry type
  const ctl = desc.find(x => ['WIDEN', 'PULL', 'RESTORE'].includes((x.data as any)?.op));
  const quoteState = !pool || (ctl?.data as any)?.op === 'PULL' ? 'PULLED' : (ctl?.data as any)?.op === 'WIDEN' ? 'WIDENED' : 'LIVE';
  // newest entry that carries an estimate: the moment the agent last priced the market
  const last = desc.find(x => (x.data as any)?.estimate), nowSec = Math.floor(Date.now() / 1000);
  const heartbeat = { lastQuoteAt: last?.at ?? null, lastQuoteSeq: last?.seq ?? null, ageSec: last ? nowSec - last.at : null, fresh: last ? nowSec - last.at < 300 : false };
  const veto = desc.find(x => x.t === 'veto');
  const memo: any = await fetch(`https://testnet.mirrornode.hedera.com/api/v1/transactions?account.id=${process.env.OWNER_TESTNET_ACCOUNT_ID || '0.0.11757504'}&transactiontype=CRYPTOTRANSFER&order=desc&limit=40`).then(r => r.json()).catch(() => ({}));
  const approvalTx = (memo.transactions ?? []).find((t: any) => Buffer.from(t.memo_base64 ?? '', 'base64').toString().startsWith('prism-maker approve'));
  const hashscanTx = (t: string | undefined) => (t ? `${HASHSCAN}/transaction/${t}` : null);
  const evidence = {
    createTx: { id: process.env.PM_CREATE_TX || '0x6e1168442376041f7339ce267c9ba50390af7168ed12f5d1410ecc82b5561bca', url: hashscanTx(process.env.PM_CREATE_TX || '0x6e1168442376041f7339ce267c9ba50390af7168ed12f5d1410ecc82b5561bca') },
    poolOpenTx: { id: process.env.PM_POOL_TX || '0xcb044bfcf528417c96d0859e944f270d4c2f07794b09a93e2deecb8564398439', url: hashscanTx(process.env.PM_POOL_TX || '0xcb044bfcf528417c96d0859e944f270d4c2f07794b09a93e2deecb8564398439') },
    approvalMemoTx: approvalTx ? { id: approvalTx.transaction_id, url: hashscanTx(approvalTx.consensus_timestamp) } : null,
    liquidityRemovalTx: (() => { const r = desc.find(x => x.t === 'widen' || x.t === 'pull'); const h = (r?.data as any)?.tx; return h ? { id: h, url: hashscanTx(h) } : null; })(),
  };
  // scoreboard: everything below is derived from HCS entries and chain reads, nothing is stored off chain
  const fills = desc.filter(x => x.t === 'fill'), news = desc.filter(x => x.t === 'news');
  const edge = fills.reduce((a, x) => { const d: any = x.data; if (!d?.stakePools || !d?.p) return a; const Y = Number(d.stakePools.yes), N = Number(d.stakePools.no), T = Y + N, fy = (d.p * T) / Y, fn = ((1 - d.p) * T) / N; const got = Number(d.noIn) * fn + Number(d.yesIn) * fy, gave = Number(d.yesOut) * fy + Number(d.noOut) * fn; return { hbar: a.hbar + (got - gave) / 1e8, n: a.n + 1, vol: a.vol + gave / 1e8 }; }, { hbar: 0, n: 0, vol: 0 });
  const paid = news.reduce((a, x) => a + Number((x.data as any)?.paid?.amountAtomic ?? 0), 0) / 1e8;
  const scoreboard = { asOf: Math.floor(Date.now() / 1000), spot: est?.estimate?.spot ?? null, strike: m.strike, expiry: m.expiry, p: est?.estimate?.p ?? null, poolP: pool?.p ?? null, inventoryHbar: est?.inventoryHbar ?? null, fills: fills.length, newsPurchases: news.length, x402SpentHbar: +paid.toFixed(4), hcsMessages: msgs.length, edgeCapturedHbar: edge.n ? +edge.hbar.toFixed(4) : null, edgeFills: edge.n, edgeVolumeHbar: edge.n ? +edge.vol.toFixed(4) : null, edgeBasis: 'fills logged with stake pools, valued at the agent probability at fill time' };
  const venues = await crossVenue().catch(() => []);
  return json({
    market: { id: String(m.id), question: `Will HBAR/USD be at or above $${m.strike} at ${new Date(m.expiry * 1000).toISOString().replace('.000Z', 'Z')}?`, strike: m.strike, expiry: m.expiry, yesPool: Number(m.yesPool) / 1e8, noPool: Number(m.noPool) / 1e8, contractUrl: `${HASHSCAN}/contract/${process.env.PREDERA_ADDRESS || '0x2528B83f1B73780a226838039376cc1435b5F289'}`, yesToken: `${HASHSCAN}/token/0.0.${parseInt(m.yesToken.slice(2), 16)}`, noToken: `${HASHSCAN}/token/0.0.${parseInt(m.noToken.slice(2), 16)}` },
    pool, agent: est ? { p: est.estimate.p, sigma: est.estimate.sigma, pModel: est.estimate.pModel, prism: est.estimate.prism, newsShift: est.estimate.newsShift, inventoryHbar: est.inventoryHbar, half: est.half, halfParts: est.halfParts ?? null, spot: est.estimate.spot, confidence: est.estimate.confidence ?? null, pLo: est.estimate.pLo ?? null, pHi: est.estimate.pHi ?? null, calibration: est.estimate.calibration ?? null } : null,
    prism: prism ? { question: prism.question, strike: prism.strike, expiry: prism.expiry, odds: prism.odds, modelP: prism.modelP } : null,
    venues, scoreboard, guardrails: boot ?? null, usage, quoteState, heartbeat, evidence,
    ruling: veto ? { seq: veto.seq, at: veto.at, reason: veto.reason, verdict: ((veto.data as any)?.risk?.verdict ?? 'veto'), link: veto.link } : null,
    topic: topic ? { id: topic, url: `${HASHSCAN}/topic/${topic}`, mirror: `https://testnet.mirrornode.hedera.com/api/v1/topics/${topic}/messages?order=desc&limit=10` } : null,
    log: log.reverse().slice(0, 60), counts: log.reduce<Record<string, number>>((a, x) => ((a[x.t] = (a[x.t] ?? 0) + 1), a), {}),
  }, 200, 15);
}
