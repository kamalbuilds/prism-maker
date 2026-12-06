import { fetchPaidNews } from '../src/news/client.js';
const r = await fetchPaidNews(Math.floor(Date.now() / 1000) - 24 * 3600);
console.log(r.ok ? JSON.stringify({ ok: true, rationale: r.signal.rationale, n: r.signal.headlines.length, top: r.signal.headlines.slice(0, 3).map(h => h.title), payment: r.signal.payment }, null, 1) : r);
