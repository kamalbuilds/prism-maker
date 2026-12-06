import { readFileSync } from 'node:fs';
import { combine, prismReference, realisedVol, spotPrice } from '../src/estimator.js';
import { readInventory, readPool } from '../src/market.js';
import { plan } from '../src/quoter.js';
import { readMode } from '../src/guard.js';
import { getMarket } from '../src/venue/predera.js';
// Shows what the quoter would do for the current pool with and without the cached paid news.
const m = await getMarket(11n), [spot, vol] = await Promise.all([spotPrice(), realisedVol()]), prism = await prismReference(spot, vol);
const news = JSON.parse(readFileSync('data/agent.json', 'utf8')).news;
const pool = await readPool('11'), inv = await readInventory(pool);
for (const [n, nw] of [['no news', null], ['with news', news]] as const) { const e = combine(spot, m.strike, m.expiry, vol, prism, nw, '11'), p = plan(e, pool, inv, readMode('11')); console.log(n.padEnd(10), 'p', e.p.toFixed(3), 'sigma', e.sigma.toFixed(3), 'pool', pool.poolP.toFixed(3), 'target', p.targetP.toFixed(3), 'half', p.half.toFixed(3), 'gap', (pool.poolP - p.targetP).toFixed(3), p.op, p.reasons.join(' | ').slice(0, 120)); }
