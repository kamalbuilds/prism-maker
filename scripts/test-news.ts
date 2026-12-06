import assert from 'node:assert/strict';
import { parseRss, reduce } from '../src/news/reduce.js';
const xml = `<rss><channel><item><title><![CDATA[HBAR surges 12% as Hedera ETF approval nears]]></title><link>https://a/1</link><pubDate>Sun, 06 Dec 2026 08:00:00 GMT</pubDate></item><item><title>Exchange hack drains $90M, crypto market plunges</title><link>https://a/2</link><pubDate>Sun, 06 Dec 2026 07:00:00 GMT</pubDate></item></channel></rss>`;
const h = parseRss(xml, 'x'); assert.equal(h.length, 2); assert.equal(h[0].title, 'HBAR surges 12% as Hedera ETF approval nears');
const bull = reduce('HBAR', 0, [h[0]], null), bear = reduce('HBAR', 0, [h[1]], null), none = reduce('HBAR', 0, [], null);
assert.ok(bull.tilt > 0 && bear.tilt < 0 && none.tilt === 0 && none.eventRisk === 0 && bull.eventRisk > 0.1);
assert.deepEqual(reduce('HBAR', 0, h, null, 1), reduce('HBAR', 0, h, null, 1), 'deterministic');
console.log('news reducer ok');
