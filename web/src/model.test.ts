import assert from 'node:assert/strict';
import fixture from './model.fixture.json' with { type: 'json' };
import { build, countdown, detailOf, kindOf, newsOf, quoteMode, series, type State } from './model';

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

assert.equal(countdown(90061, 0), '1d 1h 1m');
console.log('model: ok,', pts.length, 'points,', s.log.length, 'log rows');
