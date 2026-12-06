# Prism Maker

An autonomous market maker for Hedera prediction markets. Prism Maker estimates a probability for the market it covers, quotes YES and NO around that estimate, re-quotes when paid news moves the odds, widens or pulls its quotes when it is uncertain, caps its inventory, and writes every decision with its reason to the Hedera Consensus Service. An LLM risk desk can veto any quote before it reaches the chain.

Built for the Smartest DeFi Agent track on Hedera. Live dashboard: https://prism-maker.vercel.app

## The market it makes

The agent creates and quotes a Predera price market on Hedera testnet: "Will HBAR/USD be at or above 0.049 at 2026-12-09 09:00 UTC?". The Predera contract mints a YES and a NO HTS token per market and settles from a Chainlink feed. Prism Maker opens a SaucerSwap V1 pool between the two tokens and runs it as a two-sided quote: the pool price is the YES/NO quote, the pool depth is the size it stands behind, and a second account we control trades against it so fills are real swaps by another account.

| what | where |
|---|---|
| Predera market 11 | [contract](https://hashscan.io/testnet/contract/0x2528B83f1B73780a226838039376cc1435b5F289), [create tx](https://hashscan.io/testnet/transaction/0x6e1168442376041f7339ce267c9ba50390af7168ed12f5d1410ecc82b5561bca) |
| YES / NO tokens | [YES 0.0.11759781](https://hashscan.io/testnet/token/0.0.11759781), [NO 0.0.11759782](https://hashscan.io/testnet/token/0.0.11759782) |
| Quote pool | [SaucerSwap pair](https://hashscan.io/testnet/contract/0x64048A567DaaA5512a07Ec8382975f066641b821), [open tx](https://hashscan.io/testnet/transaction/0xcb044bfcf528417c96d0859e944f270d4c2f07794b09a93e2deecb8564398439) |
| Decision log (HCS) | [topic 0.0.11759900](https://hashscan.io/testnet/topic/0.0.11759900) |
| Every logged decision with its transaction | [docs/EVIDENCE.md](docs/EVIDENCE.md) |

## How the agent decides

Each cycle runs the same pipeline.

1. **Estimate.** `p` is the lognormal probability that HBAR ends above the strike, from live Coinbase spot and an exponentially weighted realised volatility. Prism Market's public CLOB odds for an HBAR question are read over gRPC-web; the gap between Prism's odds and the same model on Prism's strike moves `p` by 30% of that gap.
2. **News, paid per call.** Headlines for HBAR and the crypto market come from an x402 news desk. The agent pays 0.05 HBAR per request on `hedera:testnet` through the x402.org facilitator, the payment is checked on the mirror node, and the headlines are reduced deterministically to a tilt and an event risk. News moves `p` by at most 8 points and widens the uncertainty. A spot move of 1.5% since the last purchase triggers a fresh purchase.
3. **Uncertainty.** `sigma` combines the volatility band on `p`, the disagreement between venues, and the event risk of the headlines.
4. **Quote.** The half spread is a base of 1.5 points plus half of `sigma` plus an inventory term. The target price leans against the side the agent already holds. When the pool price is outside the half spread of the target, the agent re-prices by swapping its own tokens in the pool until the price reaches the target. Above the widen threshold it cuts depth by half. Above the pull threshold it removes all liquidity, and it restores once `sigma` falls back.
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
pnpm news                # starts the x402 news desk on :4021
pnpm agent               # runs the quoting loop
pnpm taker buy-yes 0.2   # second account trades against the pool
pnpm audit               # prints the decision log from the mirror node
pnpm test                # estimator, quoter and news reducer checks
```

Requirements: Node 22, pnpm 10, a Hedera testnet ECDSA account with HBAR, any OpenAI-compatible endpoint for the risk desk.

## Tests

`pnpm test` runs three suites. Each one fails when the logic it guards is broken: flipping the inventory lean in the quoter turns `test-quoter` red.
