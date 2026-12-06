// Create the HCS audit topic (submit key = operator key), wait for the mirror node, save its id to .env.
//   HEDERA_NETWORK=testnet tsx scripts/create-topic.ts   -> HCS_TESTNET_TOPIC_ID
//   tsx scripts/create-topic.ts                          -> HCS_TOPIC_ID (mainnet)
import { execSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { hashscanUrl, hederaNet, mirrorUrl, operatorKey } from '../src/account.js';
import { createTopic, topicIdFor } from '../src/hcs.js';

const ROOT = new URL('../', import.meta.url).pathname, ENV = ROOT + '.env';
const net = process.argv.includes('--testnet') ? 'testnet' : process.argv.includes('--mainnet') ? 'mainnet' : hederaNet();
const VAR = net === 'mainnet' ? 'HCS_TOPIC_ID' : 'HCS_TESTNET_TOPIC_ID';

const have = topicIdFor(net);
if (have && !process.argv.includes('--force')) {
  console.log(JSON.stringify({ net, topicId: have, hashscan: `${hashscanUrl(net)}/topic/${have}`, note: `${VAR} already set; --force creates a new one` }, null, 1));
  process.exit(0);
}
execSync('git check-ignore -q .env', { cwd: ROOT }); // throws before anything is written if .env could be committed

const { topicId, txId } = await createTopic('prism-maker quote, news, veto and fill log', net);

let topic: any = null;
for (let i = 0; i < 40 && !topic; i++) {
  const r = await fetch(`${mirrorUrl(net)}/api/v1/topics/${topicId}`);
  if (r.ok) topic = await r.json(); else await new Promise(s => setTimeout(s, 2000));
}
if (!topic) throw new Error(`mirror never showed ${topicId}`);
const want = operatorKey(net).publicKey.toStringRaw();
if (topic.submit_key?.key !== want) throw new Error(`submit key on mirror is ${JSON.stringify(topic.submit_key)}, expected the operator key`);

const lines = existsSync(ENV) ? readFileSync(ENV, 'utf8').split('\n').filter(l => !l.startsWith(VAR + '=')) : [];
while (lines.length && lines[lines.length - 1] === '') lines.pop();
writeFileSync(ENV, [...lines, `${VAR}=${topicId}`, ''].join('\n'), { mode: 0o600 });
chmodSync(ENV, 0o600);

console.log(JSON.stringify({ net, topicId, envVar: VAR, submitKey: 'operator', topic: `${hashscanUrl(net)}/topic/${topicId}`, tx: `${hashscanUrl(net)}/transaction/${topic.created_timestamp}`, txId }, null, 1));
