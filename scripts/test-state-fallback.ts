// The state endpoint answers from the build snapshot when the chain read fails, and says so. With neither, it answers 503.
process.env.HEDERA_TESTNET_RPC_URL = 'http://127.0.0.1:9';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const snap = join(import.meta.dirname, '..', 'api/_lib/snapshot.json');
if (existsSync(snap)) rmSync(snap);
const { GET } = await import('../api/_lib/state.js');

const none = await GET();
assert.equal(none.status, 503, 'no chain, no snapshot: 503');

writeFileSync(snap, JSON.stringify({ scoreboard: { asOf: 1796000000 }, log: [{ seq: 1 }] }));
try {
  const r = await GET(), j: any = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.served.source, 'snapshot');
  assert.equal(j.served.asOf, 1796000000);
  assert.ok(j.served.reason, 'the reason travels with the stale read');
} finally { rmSync(snap); }
console.log('state fallback ok');
process.exit(0);
