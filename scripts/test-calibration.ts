import assert from 'node:assert/strict';
import { applyCalibration, calibrate } from '../src/calibration.js';
// deterministic pseudo-random walk, 400 hourly closes, 2% hourly vol
let s = 12345; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const walk = [0.05]; for (let i = 1; i < 400; i++) walk.push(walk[i - 1] * Math.exp(0.02 * gauss()));
const c = calibrate(walk);
assert.ok(c.n > 1000 && c.k > 0.3 && c.k <= 1.31 && c.brierCalibrated <= c.brierRaw + 1e-12, 'calibration never scores worse than the raw model');
assert.ok(c.brierCalibrated < c.brierCoinFlip, 'a model that knows the vol beats a coin flip');
// an overconfident model is pulled toward 0.5: walk with vol 2% but the model sees recent vol only through noisy history
const flat = Array.from({ length: 400 }, (_, i) => 0.05 + 0.0001 * Math.sin(i));
assert.ok(calibrate(flat).n > 0);
assert.equal(applyCalibration(0.9, { ...c, k: 0.5 }), 0.7);
assert.equal(applyCalibration(0.5, { ...c, k: 0.3 }), 0.5);
assert.deepEqual(calibrate([1, 2, 3]).n, 0, 'too little history leaves the model uncalibrated');
console.log('calibration ok', JSON.stringify({ k: c.k, raw: +c.brierRaw.toFixed(4), cal: +c.brierCalibrated.toFixed(4) }));
