import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { run } from '../src/agent.js';
import { installFetchTimeout, withTimeout, TimeoutError } from '../src/timeouts.js';

// child mode: run() with a stand-in cycle, as the supervisor would start it
if (process.argv[2] === 'child') {
  const step = { hang: () => new Promise<void>(() => {}), ok: async () => {}, throws: async () => { throw new Error('boom'); } }[process.argv[3] as 'hang'];
  await run({ marketId: '1', newsEveryCycles: 1, newsSpotMove: 1 }, 1, 2, step); process.exit(0);
}

// 1. withTimeout rejects a promise that never settles, and passes one that does
await assert.rejects(withTimeout(new Promise(() => {}), 50, 'never'), TimeoutError);
assert.equal(await withTimeout(Promise.resolve(7), 50, 'fast'), 7);

// 2. a server that accepts and never answers: the patched fetch aborts, an explicit signal is left alone
const srv = createServer(() => {}); await new Promise<void>(r => srv.listen(0, r));
const url = 'http://127.0.0.1:' + (srv.address() as any).port;
installFetchTimeout(300);
let t = Date.now(); await assert.rejects(fetch(url), /timeout|abort/i); assert.ok(Date.now() - t < 2000, 'fetch aborted by the default timeout');
t = Date.now(); await assert.rejects(fetch(url, { signal: AbortSignal.timeout(100) })); assert.ok(Date.now() - t < 250, 'caller signal wins');
srv.closeAllConnections(); srv.close();

// 3. a cycle that never resolves: run() must exit 1 inside the budget, not hang
const child = (budget: string, mode: string) => spawnSync('node_modules/.bin/tsx', ['scripts/test-watchdog.ts', 'child', mode], { env: { ...process.env, AGENT_CYCLE_TIMEOUT_SEC: budget }, timeout: 20_000, encoding: 'utf8' });
const hung = child('1', 'hang');
assert.equal(hung.status, 1, 'hung cycle exits 1: ' + hung.stdout + hung.stderr);
assert.match(hung.stderr, /\[watchdog\] cycle exceeded 1000ms/);
const ok = child('1', 'ok');
assert.equal(ok.status, 0, 'healthy cycles are not killed: ' + ok.stderr);
const failing = child('1', 'throws');
assert.equal(failing.status, 0, 'an ordinary cycle error is logged and the loop goes on'); assert.match(failing.stderr, /cycle error.*boom/);
console.log('watchdog ok');
