# prism-maker: why we are building it, and why a user picks it

## The one sentence

Prism Maker is the market maker a thin Hedera prediction market never had: it quotes YES and NO from its own probability, re-quotes the moment paid news arrives, vetoes its own bad quotes, and writes every decision to Hedera Consensus Service where anyone can replay it.

## Who it is for

- Hedera prediction-market operators with thin books. Prism Market's own account says "Most prediction markets do not fail on demand. They fail on liquidity." (https://x.com/PrismMarketLabs/status/2024114176583483493)
- Market creators on Predera who seed a pool once and wait.
- Agent builders on the Hedera Agent Kit who need caps, owner approval and an audit trail before an agent moves money.

## What they do today, and what breaks

They seed a pool by hand and wait for takers, or they hire nobody: "almost no one ever does this ... basically impossible without professional market makers" (https://news.ycombinator.com/item?id=47117600). The price on a quiet market is whatever the last taker left. Agent builders wire an LLM to transfer tools with a prompt as the only limit, so no reader can tell why a trade happened.

## Why prism-maker and not the others

- PolyAgents (https://ethglobal.com/showcase/polyagents-gt9jt) quotes a fixed 0.01 bid on both sides of Polymarket BTC five-minute markets and logs to Hedera in a frontend demo. Prism Maker prices a Hedera market from a probability model, and every action is a Hedera transaction with an HCS entry behind it.
- ClauseGuard (https://dev.to/doraking/clauseguard-an-ai-agent-that-reads-the-clause-before-it-trades-ethglobal-agentic-markets-505a) places one capped order when a clause matches. Prism Maker is a continuous two-sided quoter that widens, pulls and restores, and it weighs whether news is trusted before it moves a price.
- Kakashi (https://ethglobal.com/showcase/kakashi-n9u4h) checks a token and answers BUY, CAUTION or AVOID. Prism Maker carries inventory, spread and a quote through the whole market life.
- Crypto Glance (https://www.youtube.com/watch?v=dW3Kw2wjzsA) makes one guarded swap per decision. Prism Maker holds a standing quote with an inventory cap, a per-action cap and owner approval above a size threshold.
- Doing nothing leaves the book empty. A funded pool with no one re-pricing it drifts away from the news and is picked off by the first informed taker.

## What makes it ours

- One `act()` path: caps, owner approval above a size, an Agent Kit policy hook, then the chain. Success means pool reserves changed, not that a hash came back.
- Paid news: an x402 seller answers 402, the agent pays HBAR on hedera:testnet through x402.org, and the payment is checked on the Mirror Node before the headline moves the quote.
- An LLM risk desk that reads the proposed action with all its inputs and answers agree or veto. An unparseable reply is a veto.
- Prism's live CLOB odds are a third source, so the model and the venue are compared on the dashboard.
- A decision log on an HCS topic whose submit key is the agent key. Entries 7, 9, 20 and 35 carry veto reasoning; entry 31 records the inventory cap refusing a re-quote.

## The bar for "it works"

A judge opens the HCS topic on HashScan and finds, in order: a quote, a paid news item with its payment transaction, a re-quote, a veto with its reason, and a fill by another account against the pool. The pool price on chain moved from 0.405 to 0.532 after the approved re-price. Every row of docs/EVIDENCE.md links a transaction a reader can open without our server.
