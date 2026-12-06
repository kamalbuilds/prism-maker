import { stake } from '../src/venue/predera.js';
import { txLink } from '../src/venue/chain.js';
// Working inventory for re-pricing: stakes HBAR on both sides so the maker holds tokens outside the pool.
const [hbar = '3', market = process.env.PM_MARKET_ID || '11'] = process.argv.slice(2);
for (const yes of [true, false]) console.log(yes ? 'YES' : 'NO', txLink(await stake(BigInt(market), yes, BigInt(Math.round(Number(hbar) * 1e8)), 'maker')));
