import { installFetchTimeout } from '../src/timeouts.js';
installFetchTimeout();
const { run } = await import('../src/agent.js');
import { closeLog } from '../src/hcs.js';
const arg = (k: string, d: string) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
await run({ marketId: arg('market', process.env.PM_MARKET_ID || '11'), newsEveryCycles: Number(arg('news-every', '8')), newsSpotMove: Number(arg('news-move', '0.015')) }, Number(arg('interval', '90')), Number(arg('cycles', 'Infinity')));
closeLog(); process.exit(0);
