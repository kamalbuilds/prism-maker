# Verification

Every figure below is a read this page's generator made at 2026-12-06T13:34:16Z, against mirror block 44006232 at 2026-12-06T13:34:05Z. Regenerate it with `pnpm tsx scripts/verify.ts`. The generator calls the same `/api/state` code the dashboard runs, so the dashboard and this page agree.

## Claims and the call that produces each

| claim | value | read from |
|---|---|---|
| Decisions on the HCS topic | 107 decisions across 163 topic messages, newest at 2026-12-06T13:32:41Z (entry 162) | [topic 0.0.11759900 on the mirror node](https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11759900/messages?order=desc&limit=10), [HashScan](https://hashscan.io/testnet/topic/0.0.11759900) |
| Fills against the quote | 7, each re-read below as a contract result | [pool 0x64048A567DaaA5512a07Ec8382975f066641b821](https://hashscan.io/testnet/contract/0x64048A567DaaA5512a07Ec8382975f066641b821) |
| Pool reserves | 3.240 YES, 4.962 NO, pool price 0.573 | Hedera JSON-RPC `getReserves` on the pair, mirror block 44006232 at 2026-12-06T13:34:05Z |
| Paid news purchases | 19, 0.95 HBAR over x402 | 22 HBAR transfers of 0.05 from the agent account on the [mirror node](https://testnet.mirrornode.hedera.com/api/v1/transactions?account.id=0.0.10855086&transactiontype=CRYPTOTRANSFER&order=desc) |
| Prism odds, live | 0.660 on "Will HBAR be at or above $0.05 on December 16, 2026 at 18:00 UTC?" | Prism's public gRPC-web `api.ApiServicePublic/GetMarkets` at 2026-12-06T13:34:16Z |
| Prism odds, logged snapshot | 0.660 at 2026-12-06T13:32:41Z | HCS entry [162](https://hashscan.io/testnet/transaction/1796563960.208109479) |
| Brier score of the model | 0.153 against 0.250 for a coin flip, over 1390 scored questions | [brier-series.csv](brier-series.csv): 350 hourly Coinbase closes, 24 h horizon, strikes at -6, -3, 0, +3, +6 percent of spot, lambda 0.97 EWMA volatility |
| Live forecast series | 63 estimates from entry 3 to 162 | [forecast-series.csv](forecast-series.csv), scored against the settlement at 2026-12-09T09:00:38Z |

The Brier column of `brier-series.csv` reproduces the score: the mean of (model_p - outcome) squared over all rows.

## The 7 fills

| HCS entry | consensus time | swap | mirror result | transaction |
|---|---|---|---|---|
| 13 | 2026-12-06T09:23:12Z | 0.200 NO in, 0.195 YES out | SUCCESS | [0x43fddd2a...](https://hashscan.io/testnet/transaction/0x43fddd2a7c4751a6097732598d5be1a1046949af830d34a780a260370c79e1a1), [mirror](https://testnet.mirrornode.hedera.com/api/v1/contracts/results/0x43fddd2a7c4751a6097732598d5be1a1046949af830d34a780a260370c79e1a1) |
| 16 | 2026-12-06T09:26:44Z | 2.000 NO in, 1.527 YES out | SUCCESS | [0x417529bb...](https://hashscan.io/testnet/transaction/0x417529bb8745d36cf75bf9e4eec9f572c58fd5e1c6a4d53edef5dc67e4fcf039), [mirror](https://testnet.mirrornode.hedera.com/api/v1/contracts/results/0x417529bb8745d36cf75bf9e4eec9f572c58fd5e1c6a4d53edef5dc67e4fcf039) |
| 17 | 2026-12-06T09:28:13Z | 1.600 NO in, 0.849 YES out | SUCCESS | [0x7ce75340...](https://hashscan.io/testnet/transaction/0x7ce75340b1fe0b24c7e109594292bc58bfa96ef8d373d7000616f5fdd2b24624), [mirror](https://testnet.mirrornode.hedera.com/api/v1/contracts/results/0x7ce75340b1fe0b24c7e109594292bc58bfa96ef8d373d7000616f5fdd2b24624) |
| 18 | 2026-12-06T09:29:36Z | 0.800 NO in, 0.344 YES out | SUCCESS | [0x96c76583...](https://hashscan.io/testnet/transaction/0x96c765831e171311fe9afc0223fbdcd7d537cced1af5ac52fb67f66e72333b3a), [mirror](https://testnet.mirrornode.hedera.com/api/v1/contracts/results/0x96c765831e171311fe9afc0223fbdcd7d537cced1af5ac52fb67f66e72333b3a) |
| 19 | 2026-12-06T09:30:59Z | 4.000 YES in, 5.538 NO out | SUCCESS | [0x8d140793...](https://hashscan.io/testnet/transaction/0x8d140793f0a466246d1552041af2dd12e0266fa4852fdb0b908121dc3146d85d), [mirror](https://testnet.mirrornode.hedera.com/api/v1/contracts/results/0x8d140793f0a466246d1552041af2dd12e0266fa4852fdb0b908121dc3146d85d) |
| 30 | 2026-12-06T09:41:08Z | 1.000 YES in, 1.136 NO out | SUCCESS | [0x68ff501f...](https://hashscan.io/testnet/transaction/0x68ff501ff8101d770558705620dc655fc18889e7b89bb29755bfc653516f688e), [mirror](https://testnet.mirrornode.hedera.com/api/v1/contracts/results/0x68ff501ff8101d770558705620dc655fc18889e7b89bb29755bfc653516f688e) |
| 60 | 2026-12-06T11:13:36Z | 0.300 NO in, 0.208 YES out | SUCCESS | [0x19372bb5...](https://hashscan.io/testnet/transaction/0x19372bb585a77e5772a295f987964c0f5af46212cda3c86f0dc6f00a47d6838e), [mirror](https://testnet.mirrornode.hedera.com/api/v1/contracts/results/0x19372bb585a77e5772a295f987964c0f5af46212cda3c86f0dc6f00a47d6838e) |

## Fee-adjusted ledger for the operator account

Reads of every transaction the operator account 0.0.10855086 signed or paid since the Predera market was created at 2026-12-06T09:00:40.450Z: 345 transactions on the mirror node.

| line | HBAR | basis |
|---|---|---|
| Spread edge on fills | +1.4012 | 7 of 7 fills over 8.971 HBAR of volume, valued at the agent probability when each fill landed, stake pools read at the fill block. Swap outputs are net of the 0.30 percent SaucerSwap V1 fee, which accrues to the pool's liquidity providers; the agent holds 99.94 percent of the LP supply. |
| Paid news over x402 | -0.9500 | 19 purchases at 0.05 HBAR |
| HCS decision log | -1.7320 | 163 submissions at 0.0106 HBAR each |
| Network fees on contract calls | -32.1336 | 25 contract transactions, 3 of them reverted or out of gas: HBAR out of the account minus value sent |
| Pool-creation fee, one time | -42.52 | value sent with the [pool-open transaction](https://hashscan.io/testnet/transaction/0xcb044bfcf528417c96d0859e944f270d4c2f07794b09a93e2deecb8564398439) |
| Net after fees | -75.9319 | sum of the lines above |

Capital placed, not a cost: 60.00 HBAR sent with `createMarket` (token creation and settlement reserve) and 22.00 HBAR staked into the market by the operator account, held as YES and NO positions until settlement at 2026-12-09T09:00:38Z.

Edge per HBAR of volume is 0.156 HBAR, against 0.003 HBAR of pool fee per HBAR swapped.
