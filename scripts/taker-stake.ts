import { getMarket, stake } from '../src/venue/predera.js';
import { txLink } from '../src/venue/chain.js';
const [side, hbar, market = process.env.PM_MARKET_ID || '11'] = process.argv.slice(2);
const m = await getMarket(BigInt(market));
console.log('taker stake', side, hbar, txLink(await stake(BigInt(market), side === 'yes', BigInt(Math.round(Number(hbar) * 1e8)), 'taker')), m.yesToken);
