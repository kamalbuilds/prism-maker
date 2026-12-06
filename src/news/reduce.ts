import type { Headline, NewsLead, NewsSignal, X402Payment } from '../types.js';

export const FEEDS = [
  'https://www.coindesk.com/arc/outboundfeeds/rss/',
  'https://cointelegraph.com/rss',
  'https://decrypt.co/feed',
  'https://news.google.com/rss/search?q=hedera+hbar+when:2d',
];
const RELEVANT = /\b(hbar|hedera|hashgraph|saucerswap|crypto(currency)? market|bitcoin|btc|altcoins?|etf|sec\b|fomc|fed\b|rate (cut|hike)|cpi|liquidation)/i;
const SCHEDULED = /\b(fomc|fed (meeting|decision)|cpi|jobs report|payrolls|etf (decision|deadline|approval)|token unlock|mainnet (launch|upgrade)|earnings|hearing)\b/i;
const BREAKING = /\b(hack|exploit|lawsuit|sanction|ban|sec (sues|charges)|delist|halt|outage|liquidations?|crash|plunge|surge|soar|record high|approves?|approval)\b/i;
const POS = /\b(surge[sd]?|soar(s|ed)?|rall(y|ies|ied)|record high|approves?|approval|partnership|adoption|inflows?|bullish|upgrade|gains?|jumps?|jumped|rebounds?|rises?|rose|climbs?|climbed|higher|oversold|momentum builds)\b/i;
const NEG = /\b(crash(es|ed)?|plunge[sd]?|hack(ed)?|exploit|lawsuit|sec (sues|charges)|ban|delist|outflows?|bearish|slump(s|ed)?|falls?|fell|drops?|dropped|slips?|slipped|lower|declines?|declined|sell-?off|tumbles?|liquidations?)\b/i;
const W = { scheduled: 0.3, breaking: 0.15, other: 0.01 };

const tag = (x: string, t: string) => x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i'))?.[1]?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#8217;|&#039;/g, "'").replace(/&quot;/g, '"').trim() ?? '';

/** Parses RSS 2.0 items into headlines, newest first, deduplicated by title. */
export function parseRss(xml: string, publisher: string): Headline[] {
  const out: Headline[] = [];
  for (const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)) {
    const title = tag(m[1], 'title'), url = tag(m[1], 'link') || tag(m[1], 'guid'), d = Date.parse(tag(m[1], 'pubDate'));
    if (title && Number.isFinite(d)) out.push({ title, url, publishedSec: Math.floor(d / 1000), publisher });
  }
  return out;
}

export async function gather(sinceSec: number): Promise<Headline[]> {
  const all = await Promise.all(FEEDS.map(async u => {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'prism-maker-news-desk' } }); return r.ok ? parseRss(await r.text(), new URL(u).hostname.replace(/^www\./, '')) : []; } catch { return []; }
  }));
  const seen = new Set<string>();
  return all.flat().filter(h => h.publishedSec >= sinceSec && RELEVANT.test(h.title)).filter(h => { const k = h.title.toLowerCase().slice(0, 60); return seen.has(k) ? false : (seen.add(k), true); }).sort((a, b) => b.publishedSec - a.publishedSec).slice(0, 25);
}

/** Deterministic: the same headlines always give the same eventRisk, tilt and rationale. */
export function reduce(asset: string, sinceSec: number, headlines: Headline[], payment: X402Payment | null, ts = Math.floor(Date.now() / 1000)): NewsSignal {
  let score = 0, sched = 0, brk = 0, lean = 0, wsum = 0, leadMass = -1; let lead: NewsLead | null = null;
  for (const h of headlines) {
    // newer headlines count more: weight halves every 6 hours
    const w = Math.pow(0.5, Math.max(0, ts - h.publishedSec) / 21600); wsum += w;
    if (SCHEDULED.test(h.title)) { score += W.scheduled * w; sched++; } else if (BREAKING.test(h.title)) { score += W.breaking * w; brk++; } else score += W.other * w;
    const l = (POS.test(h.title) ? 1 : 0) - (NEG.test(h.title) ? 1 : 0), mass = w * (1 + (SCHEDULED.test(h.title) ? 2 : BREAKING.test(h.title) ? 1 : 0) + Math.abs(l));
    lean += w * l;
    if (mass > leadMass) { leadMass = mass; lead = { title: h.title, url: h.url, publisher: h.publisher, lean: l as -1 | 0 | 1, ageHours: +(Math.max(0, ts - h.publishedSec) / 3600).toFixed(1) }; }
  }
  const eventRisk = +(1 - Math.exp(-score)).toFixed(3);
  const tilt = headlines.length ? +Math.max(-1, Math.min(1, lean / wsum)).toFixed(2) : 0;
  const rationale = headlines.length ? `${headlines.length} headlines: ${sched} scheduled, ${brk} breaking; eventRisk ${eventRisk}, tilt ${tilt}` : 'no relevant headlines; eventRisk 0';
  return { asset, ts, sinceSec, headlines, lead, eventRisk, tilt, rationale, payment };
}
