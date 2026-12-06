import { decode, encode, unary, utf8 } from './prism/wire.js';
import { applyCalibration, IDENTITY, type Calibration } from './calibration.js';
import type { Estimate, NewsSignal, PrismRef } from './types.js';

const erf = (x: number) => { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
export const Phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
const YEAR = 365 * 86400;

/** P(S_T >= K) under a driftless lognormal. */
export function pAbove(spot: number, strike: number, sigmaAnn: number, tauSec: number): number {
  if (tauSec <= 0) return spot >= strike ? 1 : 0;
  const v = sigmaAnn * Math.sqrt(tauSec / YEAR);
  return Phi((Math.log(spot / strike) - 0.5 * v * v) / v);
}

export async function spotPrice(asset = 'HBAR'): Promise<number> {
  const r: any = await fetch(`https://api.coinbase.com/v2/prices/${asset}-USD/spot`, { signal: AbortSignal.timeout(15_000) }).then(x => x.json());
  const p = Number(r?.data?.amount); if (!(p > 0)) throw new Error('no spot for ' + asset); return p;
}
/** Annualised volatility: exponentially weighted hourly returns (lambda 0.97, half-life about 23h) over the last 300 candles, so a regime change shows up within a day. */
export async function realisedVol(asset = 'HBAR'): Promise<number> {
  const c: number[][] = await fetch(`https://api.exchange.coinbase.com/products/${asset}-USD/candles?granularity=3600`, { signal: AbortSignal.timeout(15_000) }).then(x => x.json()) as any;
  const closes = c.sort((a, b) => a[0] - b[0]).map(x => x[4]); if (closes.length < 48) throw new Error('not enough candles');
  const r = closes.slice(1).map((v, i) => Math.log(v / closes[i]));
  let w = 1, sw = 0, s2 = 0; for (let i = r.length - 1; i >= 0; i--) { s2 += w * r[i] * r[i]; sw += w; w *= 0.97; }
  return Math.sqrt(s2 / sw) * Math.sqrt(24 * 365);
}

const PRISM = process.env.PRISM_API || 'https://prism.market';
/** Prism Market's live public CLOB odds for HBAR price markets, read over gRPC-web. */
export async function prismMarkets(asset: string): Promise<{ id: string; q: string; px: number; closes: number }[]> {
  const out = await unary(PRISM, 'api.ApiServicePublic/GetMarkets', encode([[1, 'u', 50]]));
  const rows: { id: string; q: string; px: number; closes: number }[] = [];
  for (const f of decode(out).filter(f => f[0] === 1)) {
    const m: Record<number, any> = {}; for (const [n, t, v] of decode(f[2] as Uint8Array)) m[n] = t === 'b' ? utf8(v as Uint8Array) : v;
    if (m[7] || m[4] || m[5]) continue; // resolved, paused or suspended
    const closes = Date.parse(String(m[12]).replace(' +0000 UTC', 'Z').replace(' ', 'T'));
    if (new RegExp('\\b' + asset + '\\b').test(m[3]) && /at or above/i.test(m[3]) && closes > Date.now()) rows.push({ id: m[1], q: m[3], px: m[9], closes: closes / 1000 });
  }
  return rows;
}
const strikeOf = (q: string) => Number(q.match(/\$([0-9]*\.?[0-9]+)/)?.[1]);

export async function prismReference(spot: number, sigmaAnn: number): Promise<PrismRef | null> {
  const rows = await prismMarkets('HBAR').catch(() => []); if (!rows.length) return null;
  const r = rows.sort((a, b) => a.closes - b.closes)[0], strike = strikeOf(r.q); if (!(strike > 0)) return null;
  const modelP = pAbove(spot, strike, sigmaAnn, r.closes - Date.now() / 1000);
  return { question: r.q, strike, expiry: r.closes, odds: +r.px, modelP, marketId: r.id };
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const NEWS_IMPACT = 0.1;
export const PRISM_WEIGHT = 0.3;

/**
 * p = model probability, shifted by what Prism's crowd disagrees with the same model on the same asset (weight 0.3),
 * then by paid news tilt (at most 8 points). sigma widens with vol uncertainty, venue disagreement and event risk.
 */
export function combine(spot: number, strike: number, expiry: number, sigmaAnn: number, prism: PrismRef | null, news: NewsSignal | null, marketId: string, ts = Math.floor(Date.now() / 1000), cal: Calibration = IDENTITY): Estimate {
  const tau = expiry - ts;
  const pModel = applyCalibration(pAbove(spot, strike, sigmaAnn, tau), cal);
  const volBand = Math.abs(pAbove(spot, strike, sigmaAnn * 1.25, tau) - pAbove(spot, strike, sigmaAnn * 0.75, tau)) / 2;
  const disagree = prism ? prism.odds - prism.modelP : 0;
  const pPrior = clamp(pModel + PRISM_WEIGHT * disagree, 0.01, 0.99);
  const newsShift = news ? clamp(news.tilt, -1, 1) * NEWS_IMPACT * Math.min(1, news.headlines.length / 3) : 0;
  const p = clamp(pPrior + newsShift, 0.02, 0.98);
  const sigma = clamp(volBand * 0.5 + Math.abs(disagree) * 0.35 + (news?.eventRisk ?? 0) * 0.2 + Math.abs(newsShift) * 0.5, 0.01, 0.4);
  const sources0 = ['coinbase spot+1h candles', ...(prism ? ['prism.market CLOB odds (gRPC-web)'] : []), ...(news ? ['x402 news desk'] : [])];
  const sources = sources0;
  const confidence = +clamp(1 - sigma / 0.3, 0, 1).toFixed(3), pLo = clamp(p - 1.2816 * sigma, 0.01, 0.99), pHi = clamp(p + 1.2816 * sigma, 0.01, 0.99);
  return { ts, marketId, asset: 'HBAR', spot, strike, expiry, sigmaAnn, pModel, pPrism: prism?.odds ?? null, prismRef: prism, newsShift, p, sigma, confidence, pLo, pHi, calibration: cal.n ? { k: cal.k, brierRaw: cal.brierRaw, brierCalibrated: cal.brierCalibrated, n: cal.n } : null, sources: [...sources, ...(cal.n ? ['backtested calibration (Brier)'] : [])] };
}

/** Prism's open price questions next to this model's probability for the same strike and date. Strikes may carry thousands separators. */
export async function crossVenue(assets: string[] = ['HBAR', 'BTC']) {
  const out: { asset: string; question: string; strike: number; expiry: number; odds: number; modelP: number }[] = [];
  for (const a of assets) {
    const [rows, spot, vol] = await Promise.all([prismMarkets(a).catch(() => []), spotPrice(a).catch(() => 0), realisedVol(a).catch(() => 0)]);
    if (!spot || !vol) continue;
    for (const r of rows) { const k = Number(r.q.match(/\$([0-9][0-9,]*\.?[0-9]*)/)?.[1]?.replace(/,/g, '')); if (k > 0) out.push({ asset: a, question: r.q, strike: k, expiry: r.closes, odds: +r.px, modelP: pAbove(spot, k, vol, r.closes - Date.now() / 1000) }); }
  }
  return out;
}

export async function hourlyCloses(asset = 'HBAR'): Promise<number[]> {
  const c: number[][] = await fetch(`https://api.exchange.coinbase.com/products/${asset}-USD/candles?granularity=3600`, { signal: AbortSignal.timeout(15_000) }).then(x => x.json()) as any;
  return c.sort((a, b) => a[0] - b[0]).map(x => x[4]);
}
