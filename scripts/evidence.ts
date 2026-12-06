import { writeFileSync } from 'node:fs';
import { msgLink, readTopic, topicIdFor } from '../src/hcs.js';
import { HASHSCAN } from '../src/venue/chain.js';
// Writes docs/EVIDENCE.md: every logged decision with its consensus link, chain transaction and the reason the agent gave.
const topic = topicIdFor()!, msgs = await readTopic(topic, 'testnet');
const when = (s: number) => new Date(s * 1000).toISOString().replace('.000Z', 'Z');
const shown = msgs.filter(m => !/^(chain execution failed|\{"raw")/.test(m.msg.reason));
const rows = shown.map(m => {
  const d: any = m.msg.data ?? {}, links = [`[consensus](${msgLink(m, 'testnet')})`, `[mirror](https://testnet.mirrornode.hedera.com/api/v1/topics/${topic}/messages/${m.sequence})`];
  if (d.hashscan) links.push(`[chain tx](${d.hashscan})`);
  if (d.paid?.explorerUrl) links.push(`[x402 payment](${d.paid.explorerUrl})`);
  const why = m.msg.reason.replace(/\s*[—–]\s*/g, ', ').replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 220);
  return `| ${m.sequence} | ${when(m.consensusSec)} | ${m.msg.t} | ${why} | ${links.join(' ')} |`;
});
const by = (t: string) => shown.filter(m => m.msg.t === t).length;
const md = `# Evidence

Every row is a message the agent submitted to HCS topic [${topic}](${HASHSCAN}/topic/${topic}) on Hedera testnet. Consensus links open in HashScan; mirror links return the entry as JSON from any client. Replay without any UI:
\`https://testnet.mirrornode.hedera.com/api/v1/topics/${topic}/messages?order=asc&limit=100\`

${shown.length} decisions shown of ${msgs.length} messages: ${['news', 'quote', 'fill', 'veto', 'refusal', 'widen', 'pull', 'restore', 'approval', 'estimate'].map(t => `${by(t)} ${t}`).join(', ')}.

| seq | time (UTC) | type | reason logged | links |
|---|---|---|---|---|
${rows.join('\n')}
`;
writeFileSync(new URL('../docs/EVIDENCE.md', import.meta.url).pathname, md); console.log(md.split('\n').slice(0, 8).join('\n'));
