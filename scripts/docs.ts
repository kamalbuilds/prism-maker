import { writeFileSync } from 'node:fs';
import { readTopic, topicIdFor } from '../src/hcs.js';
import { readInventory, readPool } from '../src/market.js';
import { getMarket } from '../src/venue/predera.js';
import { HASHSCAN } from '../src/venue/chain.js';
// Regenerates docs/PRISM.md, docs/SETTLEMENT.md and docs/NEWS.md from the HCS log and chain reads.
const topic = topicIdFor()!, msgs = await readTopic(topic, 'testnet'), desc = [...msgs].reverse();
const iso = (s: number) => new Date(s * 1000).toISOString().replace('.000Z', 'Z');
const link = (m: (typeof msgs)[number]) => `${HASHSCAN}/transaction/${m.consensusTs}`;
const est = desc.find(m => (m.msg.data as any)?.estimate?.prismRef);
const out = (f: string, s: string) => writeFileSync(new URL('../docs/' + f, import.meta.url).pathname, s);

// ---- PRISM.md
if (est) {
  const d: any = est.msg.data, e = d.estimate, r = e.prismRef;
  out('PRISM.md', `# Prism Market reference input

Prism Market's public gRPC-web API (\`api.ApiServicePublic/GetMarkets\` on https://prism.market) lists its live HBAR price question. The agent reads it every cycle and blends the disagreement between Prism's odds and its own model into the estimate.

Snapshot logged to HCS entry [${est.sequence}](${link(est)}) at ${iso(est.consensusSec)}:

| field | value |
|---|---|
| Prism market id | \`${r.marketId}\` |
| Question | ${r.question} |
| Strike | $${r.strike} |
| Closes | ${iso(r.expiry)} |
| Prism CLOB odds | ${r.odds.toFixed(3)} |
| This model's probability for Prism's strike and date | ${r.modelP.toFixed(3)} |
| Disagreement | ${(r.odds - r.modelP).toFixed(3)} |
| Shift applied to p (30% of the disagreement) | ${(d.estimate.prismWeightShift ?? 0.3 * (r.odds - r.modelP)).toFixed(3)} |
| p for the Predera market after the shift and news | ${e.p.toFixed(3)} (model alone ${e.pModel.toFixed(3)}) |

Reproduce: \`pnpm tsx scripts/estimate.ts 11\` prints the same fields from the live API.
`);
}

// ---- SETTLEMENT.md
const m = await getMarket(11n), pool = await readPool('11'), inv = await readInventory(pool);
const T = Number(m.yesPool + m.noPool), perYes = T / Number(m.yesPool), perNo = T / Number(m.noPool);
const yes = Number(inv.yes) / 1e8, no = Number(inv.no) / 1e8;
out('SETTLEMENT.md', `# What happens at expiry

Market 11 expires ${iso(m.expiry)}. The Predera contract booked its own settlement call with the Hedera Schedule Service when the market was created. It settles on the first Chainlink HBAR/USD round published at or after expiry, with Pyth as the fallback and a refund path if neither lands. YES wins when the settlement price is at or above $${m.strike}.

Winning tokens redeem for a pro-rata share of both stake pools through \`redeem\`, with no approve step because the contract holds the wipe key. Position as of ${iso(Math.floor(Date.now() / 1000))}:

| | |
|---|---|
| Stake pools | YES ${(Number(m.yesPool) / 1e8).toFixed(2)} HBAR, NO ${(Number(m.noPool) / 1e8).toFixed(2)} HBAR |
| Payout per winning YES token | ${perYes.toFixed(4)} HBAR |
| Payout per winning NO token | ${perNo.toFixed(4)} HBAR |
| Agent inventory (wallet plus its share of the pool) | ${yes.toFixed(2)} YES, ${no.toFixed(2)} NO |
| Agent payout if YES wins | ${(yes * perYes).toFixed(2)} HBAR |
| Agent payout if NO wins | ${(no * perNo).toFixed(2)} HBAR |
| Net payout skew the inventory cap limits | ${inv.netHbar.toFixed(2)} HBAR |

Before expiry the agent removes pool liquidity with the same \`PULL\` action it uses for uncertainty, so the tokens come back to the wallet and redeem directly. \`scripts/docs.ts\` regenerates this page from chain reads.
`);

// ---- NEWS.md
const news = desc.filter(x => x.msg.t === 'news'), paid = news.reduce((a, x) => a + Number((x.msg.data as any)?.paid?.amountAtomic ?? 0), 0) / 1e8;
const withDelta = news.find(x => (x.msg.data as any)?.pBefore != null) ?? news[0], dd: any = withDelta?.msg.data ?? {};
out('NEWS.md', `# The x402 news desk

Source: CoinDesk, Cointelegraph, Decrypt and Google News RSS, filtered to HBAR and crypto-market headlines, sold at https://prism-maker.vercel.app/api/news for 0.05 HBAR per request on \`hedera:testnet\` through the x402.org facilitator.

Unpaid request, 402 with the payment requirement:

\`\`\`bash
curl -i https://prism-maker.vercel.app/api/news
# HTTP/2 402
# payment-required: base64 JSON, scheme exact, network hedera:testnet, asset 0.0.0 (HBAR), amount 5000000 tinybar, payTo 0.0.11757504
\`\`\`

Paid so far: ${news.length} purchases, ${paid.toFixed(2)} HBAR, each logged to HCS with its payment transaction.

Latest purchase that carries the before and after estimate, HCS entry [${withDelta?.sequence}](${withDelta ? link(withDelta) : ''}) at ${withDelta ? iso(withDelta.consensusSec) : ''}:

| field | value |
|---|---|
| Lead headline | ${dd.lead ? dd.lead.title + ' (' + dd.lead.publisher + ', ' + dd.lead.ageHours + 'h old)' : 'n/a'} |
| Tilt / event risk | ${dd.tilt} / ${dd.eventRisk} |
| p before, after | ${dd.pBefore?.toFixed(3)}, ${dd.pAfter?.toFixed(3)} (${dd.delta >= 0 ? '+' : ''}${dd.delta}) |
| sigma before, after | ${dd.sigmaBefore?.toFixed(3)}, ${dd.sigmaAfter?.toFixed(3)} |
| Payment | ${dd.paid?.explorerUrl ? '[transaction](' + dd.paid.explorerUrl + ')' : 'n/a'} |
`);
console.log('docs written, news purchases', news.length, 'paid', paid.toFixed(2), 'HBAR');
