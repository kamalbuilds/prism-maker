import { readPool } from '../src/market.js';
import { swap } from '../src/venue/pool.js';
import { signer, txLink, htsBalance } from '../src/venue/chain.js';
// The second account we control. It trades against the agent's pool so every fill is a real on-chain swap by a different account.
// usage: taker.ts buy-yes|buy-no <tokens> [market]
const [dir, amt, market = process.env.PM_MARKET_ID || '11'] = process.argv.slice(2);
const pool = await readPool(market), t = signer('taker');
const units = BigInt(Math.round(Number(amt) * 1e8));
const [from, to] = dir === 'buy-yes' ? [pool.noToken, pool.yesToken] : [pool.yesToken, pool.noToken];
console.log('taker', t.accountId, dir, amt, 'pool p before', pool.poolP.toFixed(3), 'holds', await htsBalance(t.accountId, from));
const r = await swap(from, to, units, 200, 'taker');
console.log('FILL', txLink(r.hash), 'quoted out', r.quotedOut, 'pool p after', (await readPool(market)).poolP.toFixed(3));
