# What happens at expiry

Market 11 expires 2026-12-09T09:00:38Z. The Predera contract booked its own settlement call with the Hedera Schedule Service when the market was created. It settles on the first Chainlink HBAR/USD round published at or after expiry, with Pyth as the fallback and a refund path if neither lands. YES wins when the settlement price is at or above $0.049.

Winning tokens redeem for a pro-rata share of both stake pools through `redeem`, with no approve step because the contract holds the wipe key. Position as of 2026-12-06T11:17:39Z:

| | |
|---|---|
| Stake pools | YES 14.00 HBAR, NO 16.00 HBAR |
| Payout per winning YES token | 2.1429 HBAR |
| Payout per winning NO token | 1.8750 HBAR |
| Agent inventory (wallet plus its share of the pool) | 12.88 YES, 9.22 NO |
| Agent payout if YES wins | 27.59 HBAR |
| Agent payout if NO wins | 17.29 HBAR |
| Net payout skew the inventory cap limits | 5.15 HBAR |

Before expiry the agent removes pool liquidity with the same `PULL` action it uses for uncertainty, so the tokens come back to the wallet and redeem directly. `scripts/docs.ts` regenerates this page from chain reads.
