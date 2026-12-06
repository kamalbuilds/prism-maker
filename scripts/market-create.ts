import { createMarket, getMarket, PREDERA } from '../src/venue/predera.js';
import { pub, txLink, hbarBalance, signer } from '../src/venue/chain.js';
import { parseAbi } from 'viem';

const cfg = parseAbi(['function minDuration() view returns (uint64)', 'function maxDuration() view returns (uint64)', 'function minReserve() view returns (uint256)']);
const [minD, maxD, minR] = await Promise.all(['minDuration', 'maxDuration', 'minReserve'].map(f => pub.readContract({ address: PREDERA, abi: cfg, functionName: f as any })));
console.log('min/max duration s', minD, maxD, 'minReserve tinybar', minR);
const spot = Number((await fetch('https://api.coinbase.com/v2/prices/HBAR-USD/spot').then(r => r.json()) as any).data.amount);
const days = Number(process.argv[2] ?? 3);
const dur = Math.min(Number(maxD) - 600, days * 86400);
const strike = Math.round(spot * 1000) / 1000;
const expiry = Math.floor(Date.now() / 1000) + dur;
const s = signer('maker');
console.log('maker', s.accountId, 'hbar', Number(await hbarBalance(s.accountId)) / 1e8, 'spot', spot, 'strike', strike, 'expiry', new Date(expiry * 1000).toISOString());
const { hash, id } = await createMarket('HBAR/USD', strike, expiry, 6000000000n);
const m = await getMarket(id);
console.log('MARKET', id, 'tx', txLink(hash)); console.log(JSON.stringify(m, (_, v) => typeof v === 'bigint' ? v.toString() : v));
