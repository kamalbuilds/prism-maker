# Prism Maker

An autonomous market maker for Hedera prediction markets. Prism Maker estimates a probability for every market it covers, quotes YES and NO around that estimate, re-quotes when news moves the odds, widens or pulls its quotes when it is uncertain, caps its inventory, and writes every quote with its reason to the Hedera Consensus Service. An LLM risk desk can veto any quote before it reaches the chain.

Built for the Smartest DeFi Agent track on Hedera.

## How the agent decides

Each cycle runs the same pipeline for every market:

1. **Estimate.** A probability model turns the market question and live inputs into `p` with an uncertainty band `sigma`. Price-threshold markets use a lognormal model on the live spot price and realised volatility. Prism Market's public CLOB odds for the same asset are read over gRPC-web and blended in as a cross-venue prior.
2. **News.** Headlines are bought per request over x402, paid from the agent's own wallet under a daily spend cap. A headline that moves `p` by more than the re-quote threshold triggers an immediate re-quote.
3. **Quote.** The agent posts YES and NO prices around `p`. The half-spread is the base spread plus a multiple of `sigma`, plus an inventory skew that leans against the side it already holds.
4. **Risk.** Hard rules run first: per-quote size cap, inventory cap per side, daily loss cap. Anything above the owner-approval threshold waits for an owner-signed approval. Then the LLM risk desk reads the proposed quote with its inputs and answers APPROVE or VETO with a reason.
5. **Execute.** Every state-changing call goes through one guarded `act()` path built on the Hedera Agent Kit policy hook. The policy checks the target contract, the caps, and the approval before the transaction is built.
6. **Prove.** The decision, its inputs, the risk desk verdict and the transaction id are submitted to an HCS topic whose submit key is the agent key. The audit page reads the topic back from the mirror node and verifies each entry.

When `sigma` is above the pull threshold, or the risk desk vetoes, the agent pulls its quotes instead of widening further, and the refusal is logged with the same detail as a fill.

## Architecture

```
news (x402) ─┐
spot + vol ──┼─> estimator ─> quoter ─> risk rules ─> LLM risk desk ─> act() ─> Hedera testnet
Prism odds ──┘                                                            │
                                                                          └─> HCS decision log ─> audit API ─> dashboard
```

- `src/` agent loop, estimator, quoter, guarded `act()`, risk desk, HCS client, x402 news client
- `scripts/` run the agent, create the HCS topic, audit the log, key setup
- `api/` and `web/` read-only audit API and dashboard, deployed on Vercel
- `docs/DEMO.md` demo video script

## Setup

```bash
pnpm install
cp .env.example .env     # operator key, HCS topic, LLM endpoint, caps
pnpm topic               # creates the HCS decision topic
pnpm agent               # runs the quoting loop
pnpm audit               # reads the topic back and verifies every entry
pnpm web:dev             # dashboard
```

Requirements: Node 22, pnpm 10, a Hedera testnet ECDSA account with HBAR, any OpenAI-compatible endpoint for the risk desk.

## Evidence

HashScan links for the live testnet run, the HCS topic and the deployed dashboard are added here as each milestone lands.
