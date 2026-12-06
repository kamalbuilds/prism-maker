import { readTopic, msgLink, topicIdFor } from '../src/hcs.js';
const id = process.argv[2] ?? topicIdFor()!; const rows = await readTopic(id, 'testnet');
for (const m of rows) console.log(m.sequence, m.msg.t.padEnd(8), m.msg.marketId, new Date(m.consensusSec * 1000).toISOString().slice(11, 19), m.msg.reason.slice(0, 110), '\n   ', msgLink(m, 'testnet'));
console.log(rows.length, 'messages on', id);
