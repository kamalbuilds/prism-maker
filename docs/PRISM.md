# Prism Market reference input

Prism Market's public gRPC-web API (`api.ApiServicePublic/GetMarkets` on https://prism.market) lists its live HBAR price question. The agent reads it every cycle and blends the disagreement between Prism's odds and its own model into the estimate.

Snapshot logged to HCS entry [66](https://hashscan.io/testnet/transaction/1796555819.508710104) at 2026-12-06T11:17:00Z:

| field | value |
|---|---|
| Prism market id | `01a21f34-190a-7438-8573-f4f28d5ca552` |
| Question | Will HBAR be at or above $0.05 on December 16, 2026 at 18:00 UTC? |
| Strike | $0.05 |
| Closes | 2026-12-16T18:00:00Z |
| Prism CLOB odds | 0.660 |
| This model's probability for Prism's strike and date | 0.404 |
| Disagreement | 0.256 |
| Shift applied to p (30% of the disagreement) | 0.077 |
| p for the Predera market after the shift and news | 0.539 (model alone 0.451) |

Side by side: Prism's question is $0.05 on 2026-12-16 18:00 UTC, the Predera market is $0.049 on 2026-12-09 09:00 UTC. Prism is a cross-check, not a price input: the agent moves `p` by 30% of the gap between Prism's odds and its own model on Prism's strike, and the risk desk rules on the blend (HCS entry [35](https://hashscan.io/testnet/transaction/1796550266.747283104)).

Reproduce: `pnpm tsx scripts/estimate.ts 11` prints the same fields from the live API.
