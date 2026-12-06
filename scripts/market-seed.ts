import { associate, stake, getMarket } from '../src/venue/predera.js';
import { openPool, reserves } from '../src/venue/pool.js';
import { signer, hbarBalance, htsBalance, txLink } from '../src/venue/chain.js';
const id = BigInt(process.argv[2] ?? 11);
const m = await getMarket(id);
const maker = signer('maker'), taker = signer('taker');
console.log('hbar maker', Number(await hbarBalance(maker.accountId)) / 1e8, 'taker', Number(await hbarBalance(taker.accountId)) / 1e8);
for (const t of [m.yesToken, m.noToken]) for (const r of ['maker', 'taker'] as const) { const h = await associate(t, r); console.log('associate', r, t.slice(-6), h ? txLink(h) : 'done'); }
const yes = await stake(id, true, 800_000_000n, 'maker'); console.log('stake YES 8', txLink(yes));
const no = await stake(id, false, 800_000_000n, 'maker'); console.log('stake NO 8', txLink(no));
const pool = await openPool(m.yesToken, m.noToken, 700_000_000n, 700_000_000n, 'maker'); console.log('pool', txLink(pool.hash), 'fee tinybar', pool.feeTinybar);
console.log('reserves', await reserves(m.yesToken, m.noToken));
console.log('maker YES', await htsBalance(maker.accountId, m.yesToken), 'NO', await htsBalance(maker.accountId, m.noToken));
