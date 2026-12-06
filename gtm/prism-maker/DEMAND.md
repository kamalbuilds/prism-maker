# prism-maker: what users said they want

One block per piece of evidence. The quote is verbatim from the URL; `gtm verify` fetches it.
Minimums: 3 X authors, 2 Reddit/HN/forum threads, 2 blogs or newsletters, 1 paper.

### Prism wants two-sided resting liquidity, because markets fail on thin books
https://x.com/PrismMarketLabs/status/2024114176583483493
> Most prediction markets do not fail on demand.
> They fail on liquidity.
> Wide spreads. Thin books. Fake depth.
who: @PrismMarketLabs
date: 2026-02-18
means: the venue operator names thin books as the failure; the agent quotes both sides continuously so a book never sits empty.

### Prism pays for two-sided resting orders near the price
https://x.com/PrismMarketLabs/status/2123182407994253772
> Place resting limit orders on both sides of a market, close to the current price, and earn $PRSM based on your share of the book.
who: @PrismMarketLabs
date: 2026-11-18
means: Limit Order Mining Round 1 pays for the behaviour the agent runs every cycle, two-sided depth near the price, and the agent reads Prism's CLOB odds so its price stays on the venue's number.

### A market nobody can quote has no price
https://x.com/debar_fx/status/2128109478662873543
> A market nobody can quote has no price
who: @debar_fx
date: 2026-12-02
means: market creators know a market without a quoter is unusable; the agent is that quoter for Hedera markets with empty books.

### Thin liquidity and no transparent way for automated systems to participate
https://x.com/Thaolarry01/status/2127617686855110660
> thin liquidity, over reliance on market makers and the lack of a transparent way for automated systems to participate
who: @Thaolarry01
date: 2026-12-01
means: every quote, veto and fill lands on an HCS topic anyone can replay from the Mirror Node, which is the transparent participation path.

### Order books only have liquidity where someone left an order
https://x.com/abishal_crypto/status/2124362016714297425
> Wide spreads hold prediction markets back. An order book only has liquidity where someone left an order
who: @abishal_crypto
date: 2026-11-22
means: the agent keeps orders resting on both sides and reports spread and uptime so the gap between orders closes.

### Hedera judges give extra points for guardrails
https://x.com/W3B_AI_SR/status/2127902699421040782
> Guardrails like spend limits earn extra points.
who: @W3B_AI_SR
date: 2026-12-01
means: the portal text lists "Guardrails like spending limits or human approval for large moves" under Smartest DeFi Agent; src/guard.ts enforces caps, owner approval and an Agent Kit policy hook before any transaction.

### Funding a market yourself without market makers does not work
https://news.ycombinator.com/item?id=47117600
> you can create a market and fund it yourself, but almost no one ever does this... basically impossible without professional market makers
who: dakolli
date: 2026-02-23
means: small venues cannot hire a desk; a guardrailed agent is the desk they can run.

### Big venues staff market makers for the quiet contracts
https://news.ycombinator.com/item?id=47878872
> in-house market makers and contractors. They provide liquidity for less-active contracts
who: tantalor
date: 2026-04-23
means: the quiet markets are the ones that need a maker; Prism has no desk of its own for them.

### Small LPs quote for rewards and track what a two-sided quote earns
https://www.reddit.com/r/Polymarket/comments/1y4fge1/
> estimates what a minimum-size two-sided quote would earn per $100 of capital per day... If you quote with a few hundred or a few thousand dollars, Liquidity Rewards are the main incentive left
who: u/LPRewardsRadar
date: 2026-11-23
means: small quoters live on rewards, so every cycle logs its half spread and depth to HCS, the inputs a rewards program scores.

### Prism rewards high-quality two-sided limit orders
https://docs.prism.market/protocol/liquidity-mining-limit-order-mining.md
> It rewards users who actively provide high-quality, two-sided limit orders that improve the trading experience... Maintain tight spreads (orders close to the mid-price).
who: Prism Market docs
date: 2026-12-06
means: the quoter's half spread, depth and always-on cycle map to the Q-Score tiers of spread, size and uptime.

### An agent that reads news must be checked before it trades
https://dev.to/doraking/clauseguard-an-ai-agent-that-reads-the-clause-before-it-trades-ethglobal-agentic-markets-505a
> The agent does not check whether news is true.
who: ClauseGuard team (dev.to/doraking)
date: 2026-12-05
means: the news desk is paid per item over x402 and an LLM risk desk can veto or widen on conflicting or untrusted news, which closes the gap ClauseGuard names in its own write-up.

### Agents that rely on real-time data fit x402
https://hedera.com/blog/hedera-and-the-x402-payment-standard/
> x402 is a natural fit for AI agents that rely on real-time data to conduct research and complete tasks
who: Hedera
date: 2026-02-10
means: the agent buys each news item with an x402 payment on Hedera testnet and re-quotes after it.

### Paper: liquidity provision is the bottleneck for price discovery
https://arxiv.org/abs/2607.17991
> To ensure efficient price discovery, liquidity provision becomes ever more important.
who: Feil and Nendel, arXiv 2607.17991
date: 2026-07-20
means: the quoter prices inventory and settlement risk of a binary position, not only the spread.

### Paper: thin prediction-market books punish naive makers
https://arxiv.org/abs/2610.26789
> whose thin order books pose distinct challenges
who: Lejmi, arXiv 2610.26789
date: 2026-10-19
means: quoter and risk manager are separate roles in the agent (src/quoter.ts proposes, src/judge.ts vetoes), the decomposition the paper tests.
