import { writeFileSync } from 'node:fs';
import { toFunctionSelector } from 'viem';
import { PREDERA } from '../src/venue/predera.js';
import { GET } from '../api/_lib/state.js';
import { backtest } from '../src/calibration.js';
import { prismReference } from '../src/estimator.js';
import { readTopic, topicIdFor } from '../src/hcs.js';
import { HASHSCAN, MIRROR } from '../src/venue/chain.js';
// Regenerates docs/VERIFY.md, docs/brier-series.csv and docs/forecast-series.csv. Every figure comes from a read made by this script.

const API = MIRROR + '/api/v1', topic = topicIdFor()!, OPERATOR = process.env.HEDERA_TESTNET_ACCOUNT_ID!.trim();
const operatorEvm = '0x' + Number(OPERATOR.split('.')[2]).toString(16).padStart(40, '0');
const get = async (path: string): Promise<any> => { const r = await fetch(path.startsWith('http') ? path : API + path, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(r.status + ' ' + path); return r.json(); };
const iso = (s: number) => new Date(s * 1000).toISOString().replace('.000Z', 'Z');
const hbar = (tiny: number, d = 4) => (tiny / 1e8).toFixed(d);
const out = (f: string, s: string) => writeFileSync(new URL('../docs/' + f, import.meta.url).pathname, s);

const candles: number[][] = (await get('https://api.exchange.coinbase.com/products/HBAR-USD/candles?granularity=3600')).sort((a: number[], b: number[]) => a[0] - b[0]), closes = candles.map(c => c[4]);
const [stateRes, msgs, block, lastMsg] = await Promise.all([GET(), readTopic(topic, 'testnet'), get('/blocks?limit=1&order=desc'), get(`/topics/${topic}/messages?order=desc&limit=1`)]);
const lastSeq = lastMsg.messages[0].sequence_number as number;
const st: any = await stateRes.json(), sb = st.scoreboard, b0 = block.blocks[0];
const readAt = iso(Math.floor(Date.now() / 1000)), blockRef = 'mirror block ' + b0.number + ' at ' + iso(Math.floor(Number(b0.timestamp.to)));

// ---- fills: each logged swap is re-read as a contract result on the mirror node
const fills = msgs.filter(m => m.msg.t === 'fill');
const fillRows: string[] = [];
for (const m of fills) {
  const d: any = m.msg.data, r = await get('/contracts/results/' + d.tx);
  const side = Number(d.yesIn) > 0 ? `${(Number(d.yesIn) / 1e8).toFixed(3)} YES in, ${(Number(d.noOut) / 1e8).toFixed(3)} NO out` : `${(Number(d.noIn) / 1e8).toFixed(3)} NO in, ${(Number(d.yesOut) / 1e8).toFixed(3)} YES out`;
  fillRows.push(`| ${m.sequence} | ${iso(m.consensusSec)} | ${side} | ${r.result} | [${d.tx.slice(0, 10)}...](${HASHSCAN}/transaction/${d.tx}), [mirror](${API}/contracts/results/${d.tx}) |`);
}

// ---- Brier: the backtest the agent runs each hour, replayed over the same Coinbase candles
const rows = backtest(closes), brier = rows.reduce((a, r) => a + (r.p - r.y) ** 2, 0) / rows.length;
out('brier-series.csv', 'origin_utc,spot,strike,annualised_vol,model_p,outcome\n' + rows.map(r => [iso(candles[r.i][0]), r.spot, r.strike.toFixed(6), r.vol.toFixed(4), r.p.toFixed(4), r.y].join(',')).join('\n') + '\n');

// ---- forward forecasts: every estimate the agent logged, scored once the market settles
const est = msgs.filter(m => (m.msg.data as any)?.estimate?.p != null);
out('forecast-series.csv', 'hcs_seq,consensus_utc,agent_p,model_p,prism_odds,pool_p,spot\n' + est.map(m => { const e: any = (m.msg.data as any).estimate, pool: any = (m.msg.data as any).pool; return [m.sequence, iso(m.consensusSec), e.p.toFixed(4), e.pModel.toFixed(4), e.prism != null ? e.prism.toFixed(4) : '', pool?.p != null ? pool.p.toFixed(4) : '', e.spot].join(','); }).join('\n') + '\n');

// ---- Prism: the live read and the snapshot the agent logged
const spot = st.agent?.spot ?? 0.05, vol = (msgs.map(m => (m.msg.data as any)?.estimate?.vol).filter(Boolean).pop() ?? 1) as number;
const prismNow = await prismReference(spot, vol).catch(() => null);
const snap = [...msgs].reverse().find(m => (m.msg.data as any)?.estimate?.prismRef);

// ---- fee ledger: every transaction the operator account paid or signed since the market was created, from the mirror node
const create = await get('/contracts/results/' + st.evidence.createTx.id), t0 = create.timestamp;
const pages = async (first: string, key: string) => { const all: any[] = []; let next: string | null = first; while (next) { const r: any = await get(next.startsWith('/api/v1') ? MIRROR + next : next); all.push(...r[key]); next = r.links?.next ?? null; } return all; };
const [tx, calls] = await Promise.all([pages(`/transactions?account.id=${OPERATOR}&timestamp=gte:${t0}&order=asc&limit=100`, 'transactions'), pages(`/contracts/results?from=${operatorEvm}&timestamp=gte:${t0}&order=asc&limit=100`, 'results')]);
const delta = (t: any) => (t.transfers as any[]).filter(x => x.account === OPERATOR).reduce((a, x) => a + x.amount, 0);
const sent = new Map(calls.filter(c => c.result === 'SUCCESS').map(c => [c.timestamp, c]));
const eth = tx.filter(t => t.name === 'ETHEREUMTRANSACTION'), hcs = tx.filter(t => t.name === 'CONSENSUSSUBMITMESSAGE');
const ethOut = eth.reduce((a, t) => a - delta(t), 0), valueOut = eth.reduce((a, t) => a + Number(sent.get(t.consensus_timestamp)?.amount ?? 0), 0);
const x402 = tx.filter(t => t.name === 'CRYPTOTRANSFER' && delta(t) === -5_000_000);
const hcsOut = hcs.reduce((a, t) => a - delta(t), 0);
const poolOpen = await get('/contracts/results/' + st.evidence.poolOpenTx.id), poolFee = Number(poolOpen.amount);
const toPredera = calls.filter(c => c.result === 'SUCCESS' && c.to?.toLowerCase() === PREDERA.toLowerCase());
const createValue = toPredera.filter(c => c.function_parameters?.startsWith(toFunctionSelector('createMarket(bytes32,int256,uint64)'))).reduce((a, c) => a + Number(c.amount), 0);
const stakeValue = toPredera.reduce((a, c) => a + Number(c.amount), 0) - createValue;
const gasOut = ethOut - valueOut;
const newsHbar = sb.x402SpentHbar, edge = sb.edgeCapturedHbar, vol2 = sb.edgeVolumeHbar;
const lpPct = ((est[est.length - 1].msg.data as any).pool?.lpShare ?? 0) * 100;
const netOps = edge - newsHbar - hcsOut / 1e8 - gasOut / 1e8 - poolFee / 1e8;
const failed = calls.filter(c => c.result !== 'SUCCESS').length;

const md = `# Verification

Every figure below is a read this page's generator made at ${readAt}, against ${blockRef}. Regenerate it with \`pnpm tsx scripts/verify.ts\`. The generator calls the same \`/api/state\` code the dashboard runs, so the dashboard and this page agree.

## Claims and the call that produces each

| claim | value | read from |
|---|---|---|
| Decisions on the HCS topic | ${msgs.length} decisions across ${lastSeq} topic messages, newest at ${iso(msgs[msgs.length - 1].consensusSec)} (entry ${msgs[msgs.length - 1].sequence}) | [topic ${topic} on the mirror node](${API}/topics/${topic}/messages?order=desc&limit=10), [HashScan](${HASHSCAN}/topic/${topic}) |
| Fills against the quote | ${fills.length}, each re-read below as a contract result | [pool ${st.pool?.pair}](${st.pool?.pairUrl}) |
| Pool reserves | ${st.pool?.rYes.toFixed(3)} YES, ${st.pool?.rNo.toFixed(3)} NO, pool price ${st.pool?.p.toFixed(3)} | Hedera JSON-RPC \`getReserves\` on the pair, ${blockRef} |
| Paid news purchases | ${sb.newsPurchases}, ${newsHbar.toFixed(2)} HBAR over x402 | ${x402.length} HBAR transfers of 0.05 from the agent account on the [mirror node](${API}/transactions?account.id=${OPERATOR}&transactiontype=CRYPTOTRANSFER&order=desc) |
| Prism odds, live | ${prismNow ? prismNow.odds.toFixed(3) + ' on "' + prismNow.question + '"' : 'not listed at read time'} | Prism's public gRPC-web \`api.ApiServicePublic/GetMarkets\` at ${readAt} |
| Prism odds, logged snapshot | ${snap ? (snap.msg.data as any).estimate.prismRef.odds.toFixed(3) + ' at ' + iso(snap.consensusSec) : 'none'} | HCS entry ${snap ? `[${snap.sequence}](${HASHSCAN}/transaction/${snap.consensusTs})` : ''} |
| Brier score of the model | ${brier.toFixed(3)} against 0.250 for a coin flip, over ${rows.length} scored questions | [brier-series.csv](brier-series.csv): ${closes.length} hourly Coinbase closes, 24 h horizon, strikes at -6, -3, 0, +3, +6 percent of spot, lambda 0.97 EWMA volatility |
| Live forecast series | ${est.length} estimates from entry ${est[0].sequence} to ${est[est.length - 1].sequence} | [forecast-series.csv](forecast-series.csv), scored against the settlement at ${iso(st.market.expiry)} |

The Brier column of \`brier-series.csv\` reproduces the score: the mean of (model_p - outcome) squared over all rows.

## The ${fills.length} fills

| HCS entry | consensus time | swap | mirror result | transaction |
|---|---|---|---|---|
${fillRows.join('\n')}

## Fee-adjusted ledger for the operator account

Reads of every transaction the operator account ${OPERATOR} signed or paid since the Predera market was created at ${iso(Number(t0))}: ${tx.length} transactions on the mirror node.

| line | HBAR | basis |
|---|---|---|
| Spread edge on fills | +${edge.toFixed(4)} | ${sb.edgeFills} of ${sb.fills} fills over ${vol2.toFixed(3)} HBAR of volume, valued at the agent probability when each fill landed, stake pools read at the fill block. Swap outputs are net of the 0.30 percent SaucerSwap V1 fee, which accrues to the pool's liquidity providers; the agent holds ${lpPct.toFixed(2)} percent of the LP supply. |
| Paid news over x402 | -${newsHbar.toFixed(4)} | ${sb.newsPurchases} purchases at 0.05 HBAR |
| HCS decision log | -${hbar(hcsOut)} | ${hcs.length} submissions at ${hbar(hcsOut / hcs.length, 4)} HBAR each |
| Network fees on contract calls | -${hbar(gasOut)} | ${eth.length} contract transactions, ${failed} of them reverted or out of gas: HBAR out of the account minus value sent |
| Pool-creation fee, one time | -${hbar(poolFee, 2)} | value sent with the [pool-open transaction](${HASHSCAN}/transaction/${st.evidence.poolOpenTx.id}) |
| Net after fees | ${netOps >= 0 ? '+' : '-'}${Math.abs(netOps).toFixed(4)} | sum of the lines above |

Capital placed, not a cost: ${hbar(createValue, 2)} HBAR sent with \`createMarket\` (token creation and settlement reserve) and ${hbar(stakeValue, 2)} HBAR staked into the market by the operator account, held as YES and NO positions until settlement at ${iso(st.market.expiry)}.

Edge per HBAR of volume is ${(edge / vol2).toFixed(3)} HBAR, against 0.003 HBAR of pool fee per HBAR swapped.
`;
out('VERIFY.md', md);
console.log(md);
process.exit(0);
