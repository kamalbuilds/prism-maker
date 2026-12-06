import { getMarket } from '../../src/venue/predera.js';
import { quoteOut, reserves } from '../../src/venue/pool.js';
import { impliedP } from '../../src/quoter.js';
import { crossVenue, prismReference } from '../../src/estimator.js';
import { msgLink, readTopic, topicIdFor } from '../../src/hcs.js';
import { HASHSCAN } from '../../src/venue/chain.js';
import { json } from './http.js';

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
  const log = msgs.filter(x => !/^(chain execution failed|\{"raw")/.test(x.msg.reason)).map(x => ({ seq: x.sequence, at: x.consensusSec, t: x.msg.t, marketId: x.msg.marketId, reason: x.msg.reason.replace(/\s*[—–]\s*/g, ', '), link: msgLink(x, 'testnet'), data: x.msg.data ?? null }));
  const est = [...log].reverse().find(x => (x.data as any)?.estimate)?.data as any;
  const prism = await prismReference(est?.estimate?.spot ?? 0.05, est?.estimate?.vol ?? 1).catch(() => null);
  const boot = [...log].reverse().find(x => x.t === 'boot')?.data as any;
  const venues = await crossVenue().catch(() => []);
  return json({
    market: { id: String(m.id), question: `Will HBAR/USD be at or above $${m.strike} at ${new Date(m.expiry * 1000).toISOString().replace('.000Z', 'Z')}?`, strike: m.strike, expiry: m.expiry, yesPool: Number(m.yesPool) / 1e8, noPool: Number(m.noPool) / 1e8, contractUrl: `${HASHSCAN}/contract/${process.env.PREDERA_ADDRESS || '0x2528B83f1B73780a226838039376cc1435b5F289'}`, yesToken: `${HASHSCAN}/token/0.0.${parseInt(m.yesToken.slice(2), 16)}`, noToken: `${HASHSCAN}/token/0.0.${parseInt(m.noToken.slice(2), 16)}` },
    pool, agent: est ? { p: est.estimate.p, sigma: est.estimate.sigma, pModel: est.estimate.pModel, prism: est.estimate.prism, newsShift: est.estimate.newsShift, inventoryHbar: est.inventoryHbar, half: est.half, spot: est.estimate.spot } : null,
    prism: prism ? { question: prism.question, odds: prism.odds, modelP: prism.modelP } : null,
    venues, guardrails: boot ?? null,
    topic: topic ? { id: topic, url: `${HASHSCAN}/topic/${topic}`, mirror: `https://testnet.mirrornode.hedera.com/api/v1/topics/${topic}/messages?order=desc&limit=10` } : null,
    log: log.reverse().slice(0, 60), counts: log.reduce<Record<string, number>>((a, x) => ((a[x.t] = (a[x.t] ?? 0) + 1), a), {}),
  }, 200, 15);
}
