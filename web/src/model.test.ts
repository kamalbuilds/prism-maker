import assert from 'node:assert/strict';
import fixture from './model.fixture.json' with { type: 'json' };
import { build, countdown, detailOf, fold, groupCount, inGroup, kindOf, newsOf, quoteMode, series, tapeRows, type State } from './model';

const s = fixture as unknown as State;

// the agent logs a widen as t "pull" with op WIDEN
const widen = s.log.find(l => l.t === 'pull' && l.data.op === 'WIDEN')!;
assert.equal(kindOf(widen), 'widen');
assert.ok(s.log.some(l => l.t === 'veto') && s.log.some(l => l.t === 'refusal') && s.log.some(l => l.t === 'fill'), 'fixture covers the kinds');

// mode follows the newest control decision, not the API's quoteState
assert.equal(quoteMode(s).key, 'widened');
assert.equal(quoteMode({ ...s, pool: null }).key, 'pulled');
assert.equal(quoteMode({ ...s, log: s.log.filter(l => l.data?.op !== 'WIDEN') }).key, 'quoting');

// series is ascending and carries both lines
const pts = series(s.log);
assert.ok(pts.length > 15);
for (let i = 1; i < pts.length; i++) assert.ok(pts[i].at >= pts[i - 1].at);
assert.ok(pts.every(p => p.agent != null || p.pool != null));
assert.ok(pts.some(p => p.kind === 'news' && p.carried), 'news rides the axis');
assert.ok(pts.filter(p => !p.carried).length >= 15);
assert.ok(pts.some(p => p.kind === 'fill' && p.agent != null && p.pool != null));

// the estimate is the sum of its three terms
const b = build(s)!;
assert.ok(Math.abs(b.model + b.venueGap + b.news - b.p) < 1e-12);
assert.ok(b.venueGap > 0.05 && b.venueGap < 0.1);

// news parsing keeps title and source apart
const n = newsOf(s.log.find(l => l.t === 'news')!);
assert.ok(n.headlines.length >= 3 && n.headlines.every(h => h.title.length > 10));
assert.ok(n.headlines.some(h => h.source.length > 0));
assert.equal(n.hbar, 0.05);

// detail rows for a fill and for a veto
assert.match(detailOf(s.log.find(l => l.t === 'fill')!).rows[0][1], /in, .* out/);
assert.ok((detailOf(s.log.find(l => l.t === 'veto')!).text ?? '').length > 80);

// tab counters come from the topic-wide counts, and folding keeps every seq reachable
const c = { ...s, counts: { fill: 7, veto: 4, refusal: 1, approval: 2, news: 23, estimate: 73, boot: 18, pull: 2, restore: 1, quote: 2 } };
assert.equal(groupCount(c, 'fills'), 7);
assert.equal(groupCount(c, 'stops'), 7);
assert.equal(groupCount(c, 'news'), 23);
assert.equal(groupCount(c, 'key'), 7 + 4 + 1 + 2 + 23 + 2 + 1);
assert.equal(groupCount(c, 'all'), 133);
const holds = tapeRows(s).filter(l => kindOf(l) === 'hold');
const run = fold(holds, null);
assert.ok(run.length < holds.length && run.reduce((n, r) => n + r.n, 0) === holds.length, 'consecutive holds fold into counted rows');
assert.ok(fold(holds, holds[1].seq).length > run.length, 'the open row is never folded away');
const keyRows = fold(tapeRows(s).filter(l => inGroup(kindOf(l), 'key')), null);
assert.ok(keyRows.slice(0, 10).some(r => ['fill', 'veto'].includes(kindOf(r.l))), 'first ten key rows include a fill or veto');
const sp = (n: number) => ({ seq: n, at: n, t: 'boot', reason: 'Start', link: '', data: { limits: { perActionCapHbar: 1 } } });
assert.equal(fold([sp(9), { ...s.log[0], seq: 8, t: 'estimate' }, sp(7), sp(6)], null).length, 2, 'Start rows with the same limits fold into the newest');

assert.equal(countdown(90061, 0), '1d 1h 1m');
console.log('model: ok,', pts.length, 'points,', s.log.length, 'log rows');
