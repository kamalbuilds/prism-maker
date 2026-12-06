# prism-maker: tools that put us ahead

swept: 2026-12-06

What shipped recently (SDKs, protocol features, precompiles, papers, APIs, models) that teams on the
default stack are not using. Each entry ends adopted, spiked, rejected with a reason, or candidate.

### @x402/hedera 2.33.0, the Hedera exact scheme
https://www.npmjs.com/package/@x402/hedera
released: 2026-12-01
edge: the news desk charges and pays per item with the exact scheme on hedera:testnet, the facilitator pays gas, so the agent buys a headline and re-quotes in one request cycle.
competitors: holyaustin/x402-hedera-agent (a payment demo, no quoting). Query: gh search repos "x402 hedera" -> 2 hits, neither makes markets.
status: adopted src/news/seller.ts

### x402.org facilitator listing hedera:testnet exact
https://x402.org/facilitator/supported
released: 2026-12-06
edge: no self-hosted facilitator: one URL verifies and settles a testnet HBAR payment, feePayer 0.0.9185802 read live from the supported list today.
competitors: Turnstile and Rug Radar use Blocky402 on Hedera; no market maker found paying through it. Query: ETHGlobal showcase search "x402 market maker" -> none.
status: adopted src/news/seller.ts

### HIP-1215 Generalized Scheduled Contract Calls (Hedera Schedule Service)
https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-1215.md
released: 2026-05-06
edge: Predera markets book their own settlement through the Schedule Service, so the agent reads schedule and schedulePending from getMarket and pulls quotes before settlement without a keeper.
competitors: none found on the market-making side. Query: gh search code "hasScheduleCapacity" -> 6 hits, all hiero-consensus-node and the HIP itself, no application.
status: adopted src/venue/predera.ts

### Hedera Agent Kit 4.2.0, policy hooks on tools
https://github.com/hashgraph/hedera-agent-kit-js/releases/tag/v4.2.0
released: 2026-10-28
edge: every liquidity move runs through a PrismMakerPolicy hook that blocks above the caps before the transaction is built.
competitors: Crypto Glance enforces limits in its own code, not through the kit hook. Query: gh search repos "hedera-agent-kit policy hook" -> 0 hits.
status: adopted src/guard.ts

### Prism Market public gRPC-web order-book API
https://docs.prism.market/protocol/overview.md
released: 2026-11-13
edge: live CLOB odds from the venue feed the estimator as a third source next to spot and news, and the dashboard compares model against Prism.
competitors: none found. Query: gh search repos "hedera prediction market maker" -> 0 hits.
status: adopted src/prism/wire.ts

### Hiero SDK 2.91.0, HCS topic with an operator-only submit key
https://www.npmjs.com/package/@hiero-ledger/sdk
released: 2026-11-09
edge: only the agent can write its decision log, and any reader replays it from the Mirror Node without our server.
competitors: PolyAgents simulates HCS logging in its demo, per its ETHGlobal showcase text. Query: browser read of the PolyAgents showcase page -> 3 passages say simulated.
status: adopted src/hcs.ts

### Paper: Optimal Market Making in Prediction Markets (Feil, Nendel)
https://arxiv.org/abs/2607.17991
released: 2026-07-20
edge: quoting that controls mark-to-market inventory risk and settlement risk of the remaining binary position.
competitors: PolyAgents quotes a fixed 0.01 bid on both sides, per its showcase text. Query: arXiv "prediction market" AND "market making" -> 10 hits, none with a Hedera implementation.
status: adopted src/quoter.ts (inventory-skewed quote target; the paper's closed form is not used)

### Paper: Cooperative MARL for market making on prediction-market books (Lejmi)
https://arxiv.org/abs/2610.26789
released: 2026-10-19
edge: splits a quoter from a risk manager, the same split as src/quoter.ts proposing and src/judge.ts vetoing.
competitors: none found on Hedera. Query: same arXiv query -> 10 hits.
status: adopted src/judge.ts (quoter proposes, risk desk vetoes)

### Scaffold HBAR prediction-market template (Predera)
https://hedera.com/blog/meet-the-scaffold-hbar-template-bounty-winners/
released: 2026-10-19
edge: the only Hedera YES/NO HTS venue with a public template, so the agent has a real venue with real fills on testnet.
competitors: the template authors run it; no maker agent found. Query: gh search repos "hedera prediction market maker" -> 0 hits.
status: adopted src/venue/predera.ts

### Blocky402 facilitator
https://blocky402.com/
released: 2026-10-19
edge: second facilitator for mainnet payments.
competitors: Turnstile, Rug Radar. Query: ETHGlobal showcase "Blocky402" -> 2 hits.
status: rejected testnet runs through x402.org, which already lists hedera:testnet; Blocky402 adds nothing the demo needs

## Sweep log

- @x402/hedera "npm registry time" -> 3 versions read, 2.33.0 published 2026-12-01
- @x402/hedera "gh search repos x402 hedera" -> 2 hits, no market maker
- x402.org facilitator "GET /facilitator/supported" -> 10 kinds, hedera:testnet exact listed
- HIP-1215 "gh search code hasScheduleCapacity" -> 6 hits, all protocol repos
- HIP-1215 "git log on HIP/hip-1215.md" -> 3 commits, finalized 2026-05-06
- hedera-agent-kit "npm registry time" -> 4.2.0 published 2026-10-28
- hedera-agent-kit "gh search repos hedera-agent-kit policy hook" -> 0 hits
- prediction-market-maker "gh search repos hedera prediction market maker" -> 0 hits
- arxiv "prediction market AND market making sorted by date" -> 10 hits, two adopted
- Prism "social search Prism Market Hedera liquidity" -> 20 hits, Limit Order Mining Round 1 found
