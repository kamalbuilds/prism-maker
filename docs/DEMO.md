# Demo script (under 5 minutes, one take)

**0:00 The claim.** Screen: the dashboard at https://prism-maker.vercel.app. Voice: "Prism Maker makes a market in a Hedera prediction market. Every number on this page is read from Hedera testnet, and every decision is a consensus message you can open."

**0:20 The market and the quote.** Point at the probability rail: agent probability in blue, the pool's YES bid to ask in red, Prism Market's CLOB odds dashed. Open the pool on HashScan.

**0:50 A fill.** Terminal: `pnpm taker buy-yes 0.2`. Show the swap on HashScan, then the agent's next cycle logging the fill to HCS with the pool price before and after.

**1:30 News bought over x402.** Terminal: the news desk answers 402, the agent pays 0.05 HBAR, the payment transaction opens on HashScan, the headlines reduce to a tilt and an event risk. Show the HCS news entry and the shifted probability.

**2:20 A re-quote.** The agent compares the pool price with its new target, swaps in the pool, and the red band moves. Open the quote transaction and the HCS entry that names the reason.

**3:00 The refusal.** The risk desk vetoes an action and writes why. Show the veto entry with the desk's reasoning and the numbers it cites. Then the pull: sigma crosses the threshold, all liquidity leaves the pool, the band turns to the hatched zone.

**3:45 Limits.** An action above the approval threshold waits. The owner account sends the memo transfer, the agent executes the next cycle. Show the approval memo on HashScan.

**4:20 Replay without us.** Paste the mirror node topic URL into the browser. Every sequence number on the dashboard is there.
