# prism-maker: design

What the user sees and does, screen by screen, and the visual system it uses.

## The core loop

An operator opens the dashboard and sees the market the agent covers, the current quote, and the reason behind it. The agent runs a cycle: estimate, price news paid over x402, quote, check limits, ask the risk desk, act, log to HCS. The operator reads the decision log from the chain and approves large moves with an HBAR memo transfer.

## Screens

- Dashboard (web/src/App.tsx), one page.
- The market: a probability rail with the agent's estimate, the pool price, the quote band and Prism's odds on the same axis.
- Decision log, read from HCS: each entry with its reason, risk desk verdict and a HashScan link.
- Quote now: YES and NO prices, half spread, depth and mode (live, widened, pulled).
- Estimate: probability, uncertainty and its three sources.
- Prism Market vs the model: the gap per venue market.
- Evidence: every logged transaction a reader can open.

## States (empty, loading, error, success)

- Empty: no decisions yet shows the topic id and the command that starts the agent.
- Loading: the page reads /api/state and keeps the last good state while it refreshes.
- Error: a failed mirror read names the topic and the HTTP status and keeps the previous log.
- Success: a fill or a veto appears as a new log row with its transaction link.

## Visual system

Paper background (#F4F0E6), ink text, red for the quote band, blue for the agent marker, green for Prism, amber for warnings. Inter Tight for text and a monospace face for ids and numbers. Hairline rules and a two pixel ink border under the header. No cards with shadows.
