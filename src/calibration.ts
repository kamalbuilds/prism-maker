import { pAbove } from './estimator.js';

export interface Calibration { k: number; brierRaw: number; brierCalibrated: number; brierCoinFlip: number; n: number; horizonHours: number; }
export const IDENTITY: Calibration = { k: 1, brierRaw: NaN, brierCalibrated: NaN, brierCoinFlip: 0.25, n: 0, horizonHours: 24 };

const ewmaVol = (closes: number[], end: number, lambda = 0.97): number => {
  let w = 1, sw = 0, s2 = 0;
  for (let i = end; i >= 1 && i > end - 200; i--) { const r = Math.log(closes[i] / closes[i - 1]); s2 += w * r * r; sw += w; w *= lambda; }
  return Math.sqrt(s2 / sw) * Math.sqrt(24 * 365);
};
const clamp = (x: number) => Math.min(0.999, Math.max(0.001, x));
const shrink = (p: number, k: number) => clamp(0.5 + k * (p - 0.5));

/**
 * Backtests the lognormal model on hourly closes: for every origin and strikes at -6..+6% of spot, the model's
 * P(price in horizon hours >= strike) is scored against what happened. A shrink factor k (p' = 0.5 + k (p - 0.5))
 * is chosen to minimise the Brier score, so the probabilities the agent quotes from carry measured calibration.
 */
export function backtest(closes: number[], horizonHours = 24): { i: number; spot: number; strike: number; vol: number; p: number; y: number }[] {
  const rows: { i: number; spot: number; strike: number; vol: number; p: number; y: number }[] = [];
  for (let i = 48; i + horizonHours < closes.length; i++) {
    const vol = ewmaVol(closes, i);
    for (const d of [-0.06, -0.03, 0, 0.03, 0.06]) {
      const strike = closes[i] * (1 + d);
      rows.push({ i, spot: closes[i], strike, vol, p: clamp(pAbove(closes[i], strike, vol, horizonHours * 3600)), y: closes[i + horizonHours] >= strike ? 1 : 0 });
    }
  }
  return rows;
}

export function calibrate(closes: number[], horizonHours = 24): Calibration {
  const rows = backtest(closes, horizonHours);
  if (rows.length < 100) return { ...IDENTITY, horizonHours };
  const brier = (k: number) => rows.reduce((a, r) => a + (shrink(r.p, k) - r.y) ** 2, 0) / rows.length;
  let best = 1, bestScore = brier(1);
  for (let k = 0.3; k <= 1.31; k += 0.05) { const s = brier(k); if (s < bestScore - 1e-9) { bestScore = s; best = +k.toFixed(2); } }
  return { k: best, brierRaw: brier(1), brierCalibrated: bestScore, brierCoinFlip: 0.25, n: rows.length, horizonHours };
}

export const applyCalibration = (p: number, c: Calibration) => shrink(p, c.k);
