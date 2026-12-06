import { combine, prismReference, realisedVol, spotPrice } from '../src/estimator.js';
import { getMarket } from '../src/venue/predera.js';
const m = await getMarket(BigInt(process.argv[2] ?? 11));
const [spot, vol] = await Promise.all([spotPrice(), realisedVol()]);
const prism = await prismReference(spot, vol);
console.log(JSON.stringify(combine(spot, m.strike, m.expiry, vol, prism, null, String(m.id)), null, 1));
