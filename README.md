# Prism Maker

An autonomous market maker for Hedera prediction markets. Prism Maker estimates a probability for the market it covers, quotes YES and NO around that estimate, re-quotes when paid news moves the odds, widens or pulls its quotes when it is uncertain, caps its inventory, and writes every decision with its reason to the Hedera Consensus Service. An LLM risk desk can veto any quote before it reaches the chain.

Built for the Smartest DeFi Agent track on Hedera. Live dashboard: https://prism-maker.vercel.app

## Judge in 2 minutes

1. Dashboard: https://prism-maker.vercel.app. Every figure on it is read from `/api/state`, which assembles Hedera testnet pool reads, the HCS decision topic, Coinbase spot and volatility, Prism Market odds and the x402 news desk.
2. Same data without any UI: `curl https://prism-maker.vercel.app/api/state` returns the pool, the quote state, a `heartbeat` with the age of the last quote, the scoreboard and the last 60 decisions. The decision log is on the mirror node as JSON that opens from any client: [latest 10 messages](https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11759900/messages?order=desc&limit=10), or one entry by sequence such as [entry 35](https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11759900/messages/35). In a browser, HashScan renders [topic 0.0.11759900](https://hashscan.io/testnet/topic/0.0.11759900). [docs/EVIDENCE.md](docs/EVIDENCE.md) annotates every entry with both links.
3. Seven fills against the quote, the latest [swap](https://hashscan.io/testnet/transaction/0x19372bb585a77e5772a295f987964c0f5af46212cda3c86f0dc6f00a47d6838e) at HCS entry 60. One veto with the desk's reasoning: HCS entry 35. One pull and restore: see the table below.
4. Pay for news yourself: `curl -i https://prism-maker.vercel.app/api/news` returns the HBAR payment requirement, [docs/NEWS.md](docs/NEWS.md) shows a purchase with its before and after estimate.
5. Where the Prism odds come from: [docs/PRISM.md](docs/PRISM.md). What happens at expiry: [docs/SETTLEMENT.md](docs/SETTLEMENT.md).
6. Every claim re-read from the chain: [docs/VERIFY.md](docs/VERIFY.md) lists each figure with the call that produces it, the seven fills as mirror contract results, the Brier series row by row ([brier-series.csv](docs/brier-series.csv)), the live forecast series ([forecast-series.csv](docs/forecast-series.csv)) and the fee-adjusted ledger. `pnpm tsx scripts/verify.ts` regenerates all of it.

## The market it makes

The agent creates and quotes a Predera price market on Hedera testnet: "Will HBAR/USD be at or above 0.049 at 2026-12-09 09:00 UTC?". The Predera contract mints a YES and a NO HTS token per market and settles on schedule from a Chainlink price feed with Pyth as the fallback, the Scaffold HBAR template's design ([docs/SETTLEMENT.md](docs/SETTLEMENT.md)). Prism Maker opens a SaucerSwap V1 pool between the two tokens and runs it as a two-sided quote: the pool price is the YES/NO quote, the pool depth is the size it stands behind, and fills in this run come from a second account we control that trades against the pool, so every fill is a real on-chain swap by a different account and exercises the quote, log and settlement path.

| what | where |
|---|---|
| Predera market 11 | [contract](https://hashscan.io/testnet/contract/0x2528B83f1B73780a226838039376cc1435b5F289), [create tx](https://hashscan.io/testnet/transaction/0x6e1168442376041f7339ce267c9ba50390af7168ed12f5d1410ecc82b5561bca) |
| YES / NO tokens | [YES 0.0.11759781](https://hashscan.io/testnet/token/0.0.11759781), [NO 0.0.11759782](https://hashscan.io/testnet/token/0.0.11759782) |
| Quote pool | [SaucerSwap pair](https://hashscan.io/testnet/contract/0x64048A567DaaA5512a07Ec8382975f066641b821), [open tx](https://hashscan.io/testnet/transaction/0xcb044bfcf528417c96d0859e944f270d4c2f07794b09a93e2deecb8564398439) |
| x402 news desk (HBAR, hedera:testnet) | [prism-maker.vercel.app/api/news](https://prism-maker.vercel.app/api/news) answers 402 until paid |
| Decision log (HCS) | [topic 0.0.11759900](https://hashscan.io/testnet/topic/0.0.11759900), [mirror node JSON](https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11759900/messages?order=desc&limit=10) |
| Verification of every figure | [docs/VERIFY.md](docs/VERIFY.md) |
| Every logged decision with its transaction | [docs/EVIDENCE.md](docs/EVIDENCE.md) |

## Live run on Hedera testnet

The agent runs as a supervised long-lived loop, one cycle a minute, and `/api/state` reports `heartbeat.ageSec`, the age of the newest priced quote. As of 2026-12-06 13:30 UTC the scoreboard reads:

| measure | value |
|---|---|
| Fills against the quote | 7 |
| News purchases over x402 | 19, 0.95 HBAR spent |
| Decisions on HCS | 105 and counting |
| Spread edge captured | 1.401 HBAR over 8.971 HBAR of volume across all 7 fills, valued at the agent probability at fill time with the stake pools read at each fill block |
| Quote state | WIDENED since HCS entry 33, depth cut by half |
| Newest quote | 147 s old |
| Fee-adjusted ledger, operator account | spread edge on every fill, x402 news, HCS log and contract fees as separate lines in [docs/VERIFY.md](docs/VERIFY.md), each from the mirror node |

| moment | evidence |
|---|---|
| Paid news over x402 (0.05 HBAR, hedera:testnet) | each news entry in [docs/EVIDENCE.md](docs/EVIDENCE.md) links its payment transaction |
| A fill: another account swaps against the quote | [swap](https://hashscan.io/testnet/transaction/0x43fddd2a7c4751a6097732598d5be1a1046949af830d34a780a260370c79e1a1), logged to HCS with the pool price before and after |
| Owner approval above the size threshold | [approval memo transfer](https://hashscan.io/testnet/transaction/0.0.11757504@1796549828.903957751) |
| Re-price after the approval | [swap](https://hashscan.io/testnet/transaction/0x50c71688ae92534b5399437d6ea74b488c6f6c4a8ddd42ed4e95a55785c049b3) moves the pool from 0.405 to 0.532 |
| Depth cut when paid news raises uncertainty | [liquidity removal](https://hashscan.io/testnet/transaction/0x9fb60aa9efd1a57bf2c14fb50797ab875db14761a69c09fd3dc16a59395cf07d) |
| Quotes pulled above the uncertainty limit, then restored | [pull](https://hashscan.io/testnet/transaction/0x384af7104d4a562f6c12525d4c6e6a3b4e07cef74db3e2ab32004d48859695df), [restore](https://hashscan.io/testnet/transaction/0x0079618f48c89dcccb26bf091c3e62d0cf40e205e1ce9f6184816c4161d033ba) |
| Risk desk vetoes | HCS entries 7, 9, 20 and 35 carry the desk's reasoning, for example entry 35 spots that Prism prices a harder threshold above the model's easier one |
| Inventory cap refuses a re-quote | HCS entry 31 |

## Prism as a cross-check

Prism Market lists a different question from the one the agent makes: its HBAR market asks about $0.05 on 2026-12-16 18:00 UTC, the agent's market asks about $0.049 on 2026-12-09 09:00 UTC. The agent therefore never reads Prism's price as its own. It reads the gap between Prism's odds and its own model evaluated on Prism's strike and date, and moves `p` by 30% of that gap, so both sides of the comparison share one strike.

| | Prism Market | Prism Maker |
|---|---|---|
| Strike | $0.05 | $0.049 |
| Expiry | 2026-12-16 18:00 UTC | 2026-12-09 09:00 UTC |
| Crowd odds vs model on that strike | 0.66 vs 0.41 | model 0.48, blended p 0.56 |

The risk desk audits that blend. HCS entry 35 is its veto of a re-quote because a harder-strike odds of 0.66 sits above the model's easier-strike number; the weight is capped at 30%. [docs/PRISM.md](docs/PRISM.md) carries the full snapshot.

## How the agent decides

Each cycle runs the same pipeline.

1. **Estimate.** `p` is the lognormal probability that HBAR ends above the strike, from live Coinbase spot and an exponentially weighted realised volatility. Prism Market's public CLOB odds for an HBAR question are read over gRPC-web; the gap between Prism's odds and the same model on Prism's strike moves `p` by 30% of that gap.
2. **News, paid per call.** Headlines for HBAR and the crypto market come from an x402 news desk. The news desk is a public x402 seller at https://prism-maker.vercel.app/api/news that answers HTTP 402 with a Hedera HBAR payment requirement. The agent pays 0.05 HBAR per request on `hedera:testnet` through the x402.org facilitator, the payment is checked on the mirror node, and the headlines are reduced deterministically to a tilt and an event risk, newest headlines weighted most. Each purchase is logged with its lead headline and the change it made to `p` and `sigma`; a re-quote that follows carries the headline and the delta in its reason. News moves `p` by at most 10 points and widens the uncertainty. A spot move of 1.5% since the last purchase triggers a fresh purchase.
3. **Uncertainty and calibration.** `sigma` combines the volatility band on `p`, the disagreement between venues, and the event risk of the headlines, and every estimate is logged with its 80% interval and a stated confidence. Each hour the model is backtested on 12 days of hourly HBAR closes: about 1,400 scored questions give a Brier score of 0.15 against 0.25 for a coin flip, and the agent applies the Brier-optimal shrink to its probabilities (k=0.95 for the current window; every scored row is in [docs/brier-series.csv](docs/brier-series.csv)).

| calibration and risk reading | now |
|---|---|
| Spot vs strike | $0.0506 vs $0.049 |
| Estimate p, 80% interval, confidence | 0.614, 0.45 to 0.78, 57% |
| Pool price, Prism odds on its own strike | 0.573, 0.66 |
| Sigma against widen and pull thresholds | 0.129 against 0.14 and 0.32 |
| Inventory against cap | 5.15 of 8 HBAR |
| Brier score, model against coin flip | 0.153 against 0.250 over 1,390 scored questions |

The market expires 2026-12-09 09:00 UTC; [docs/SETTLEMENT.md](docs/SETTLEMENT.md) covers the path from the Chainlink answer to redeemed YES and NO tokens.
4. **Quote.** The half spread is a base of 1.5 points plus 0.3 of `sigma` plus 3 points at the inventory cap, and each log entry records the three parts. The target price leans against the side the agent already holds. When the pool price is outside the half spread of the target, the agent re-prices by swapping its own tokens in the pool until the price reaches the target. Above the widen threshold it cuts depth by half. Above the pull threshold it removes all liquidity, and it restores once `sigma` falls back.
5. **Risk.** Code-level limits come first: a cap per action, a daily cap, an inventory cap, and owner approval above a size threshold. The approval is an HBAR memo transfer from the owner account, bound to the exact market, action, size and decision time. Then an LLM risk desk reads the proposed action with all its inputs and answers agree or veto with a reason. An unparseable reply is a veto.
6. **Execute.** Every state-changing call goes through one `act()` path built on the Hedera Agent Kit policy hook. The policy checks the target contract against an allow-list, the caps, and the approval. Success means the pool reserves changed on chain, not that a transaction hash came back.
7. **Prove.** The decision, its inputs, the risk desk verdict and the transaction id are submitted to an HCS topic whose submit key is the agent key. The dashboard and `pnpm audit` read the topic back from the mirror node.

## Architecture

```
news desk (x402, HBAR) ─┐
Coinbase spot + vol ────┼─> estimator ─> quoter ─> risk limits ─> LLM risk desk ─> act() ─> Predera + SaucerSwap (testnet)
Prism CLOB odds ────────┘                                                              │
                                                                                       └─> HCS decision log ─> /api/state ─> dashboard
```

- `src/estimator.ts` probability model and Prism reference. `src/quoter.ts` the quote policy as a pure function. `src/guard.ts` the Agent Kit policy and `act()`. `src/judge.ts` the risk desk. `src/hcs.ts` the log.
- `src/news/` the x402 seller, the paying client and the headline reducer.
- `src/venue/` Predera and SaucerSwap clients. `src/prism/wire.ts` a protobuf and gRPC-web codec for Prism's public API.
- `api/` and `web/` the read-only state endpoint and dashboard, deployed on Vercel.
- `docs/DEMO.md` the demo video script.

## Setup

```bash
pnpm install
cp .env.example .env     # operator key, taker key, owner account, LLM endpoint, limits
pnpm topic               # creates the HCS decision topic
pnpm market:create 3     # creates a market expiring in 3 days
pnpm market:seed 11      # associates tokens, stakes both sides, opens the pool
pnpm news                # runs the x402 news desk locally on :4021 (the deployed desk answers at /api/news)
pnpm agent               # runs the quoting loop
pnpm taker buy-yes 0.2   # second account trades against the pool
pnpm audit               # prints the decision log from the mirror node
pnpm test                # estimator, quoter and news reducer checks
```

Requirements: Node 22, pnpm 10, a Hedera testnet ECDSA account with HBAR, any OpenAI-compatible endpoint for the risk desk.

## Tests

`pnpm test` runs four suites (estimator, quoter, news reducer, risk desk parser). Each one fails when the logic it guards is broken: flipping the inventory lean in the quoter turns `test-quoter` red, and making the desk parser fail open turns `test-judge` red.
