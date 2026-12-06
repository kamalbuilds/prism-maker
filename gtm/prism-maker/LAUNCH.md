# prism-maker launch plan

## Who we reach, in order

| # | Who | Where | Why them first | Ask |
|---|---|---|---|---|
| 1 | Prism Market Labs, the operator whose books are thin | https://x.com/PrismMarketLabs | They pay for two-sided resting orders and name thin books as the failure | Run the agent on a Prism market for a week and point it at their CLOB odds |
| 2 | Predera market creators | https://x.com/Predera_app | Same contract template the agent already quotes on testnet | Create a market and let the agent quote it from the first block |
| 3 | IvyFi and Hedera DeFi teams tied to Prism | https://x.com/IvyFi_io | Their pool holders want depth on Prism markets | Share the dashboard link with their community |
| 4 | Agent builders on the Hedera Agent Kit | https://github.com/hashgraph/hedera-agent-kit-js | They need the policy hook and audit trail pattern | Fork src/guard.ts as the guardrail layer for their own agent |
| 5 | Small LPs and maker-bot builders | https://www.reddit.com/user/LPRewardsRadar/ and https://github.com/kachence | They already quote for rewards and publish post-mortems | Read the HCS log and say what they would change in the quoter |

## Week plan

| Day | Ship | Reach | Number we watch |
|---|---|---|---|
| 1 | Live dashboard and HCS topic link in a thread with the paid-news re-quote | Prism Market Labs, Predera | replies from operators |
| 2 | Second market quoted on Predera | Predera creators | markets quoted by the agent |
| 3 | Prism CLOB odds panel next to the model | Prism Market Labs, IvyFi | gap between model and Prism odds, in points |
| 4 | Guardrail write-up of the policy hook | Agent Kit users | forks of src/guard.ts |
| 5 | Replay script for the HCS log | LP and bot builders | distinct readers of the topic on the Mirror Node |
| 6 | Week of fills and vetoes published from the topic | all of the above | fills by accounts other than ours |
| 7 | Retro thread with counts of quotes, vetoes and fills | all of the above | fills by accounts other than ours per day |
