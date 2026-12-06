import { useEffect, useRef, useState } from 'react';

interface Log { seq: number; at: number; t: string; reason: string; link: string; data: any }
interface Ref { id: string; url: string | null }
interface State {
  market: { id: string; question: string; strike: number; expiry: number; yesPool: number; noPool: number; contractUrl: string; yesToken: string; noToken: string };
  pool: { pair: string; p: number; bid: number; ask: number; rYes: number; rNo: number; pairUrl: string } | null;
  agent: { p: number; sigma: number; pModel: number; prism: number | null; newsShift: number; inventoryHbar: number; half: number; spot: number } | null;
  prism: { question: string; odds: number; modelP: number } | null;
  venues: { asset: string; question: string; strike: number; expiry: number; odds: number; modelP: number }[];
  guardrails: { limits: { perActionCapHbar: number; dailyCapHbar: number; approvalAboveHbar: number; invCapHbar: number }; quote: { widenSigma: number; pullSigma: number; widenBps: number }; x402: { dailyCapHbar: number; perPaymentCapTinybar: string; priceTinybar: string }; riskDesk: string } | null;
  usage: { perActionUsedHbar: number; dailyUsedHbar: number; approvalUsedHbar: number };
  quoteState: string;
  evidence: { createTx: Ref; poolOpenTx: Ref; approvalMemoTx: Ref | null; liquidityRemovalTx: Ref | null };
  ruling: { seq: number; at: number; reason: string; verdict: string; link: string } | null;
  topic: { id: string; url: string; mirror: string } | null;
  log: Log[]; counts: Record<string, number>;
}
const p3 = (x: number | null | undefined) => (x == null ? 'n/a' : x.toFixed(3));
const pc = (x: number) => Math.max(0, Math.min(100, x * 100));
const hhmmss = (s: number) => new Date(s * 1000).toISOString().slice(11, 19) + 'Z';
const short = (s: string) => (s.length > 26 ? s.slice(0, 14) + '…' + s.slice(-8) : s);
const countdown = (exp: number) => { const s = Math.max(0, exp - Date.now() / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return `${d}d ${h}h ${m}m`; };
const utc = (exp: number) => new Date(exp * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const BADGE: Record<string, string> = { veto: 'action-badge--veto', pull: 'action-badge--pull', refusal: 'action-badge--veto' };
const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

function Gauge({ label, used, cap }: { label: string; used: number; cap: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const fill = cap > 0 ? Math.min(100, Math.max(0, (used / cap) * 100)) : 0;
  return (
    <div className="gauge-card">
      <span className="mono-label">{label}</span>
      <div className="gauge-track-wrap">
        <div className="gauge-track"><div ref={ref} className="gauge-fill" style={{ width: fill + '%' }} /></div>
        <div className="gauge-ticks" aria-hidden="true">{[25, 50, 75].map(t => <span key={t} className="gauge-tick" style={{ left: t + '%' }} />)}</div>
      </div>
      <div className="gauge-figure"><span>{used.toFixed(2)}</span><span>/</span><span>{cap}</span><span className="mono-label">HBAR</span></div>
    </div>
  );
}

export default function App() {
  const [s, setS] = useState<State | null>(null), [err, setErr] = useState(''), [copied, setCopied] = useState(false);
  useEffect(() => {
    const go = () => fetch('/api/state').then(r => r.json()).then(j => (j.error ? setErr(j.error) : (setS(j), setErr('')))).catch(e => setErr(String(e)));
    go(); const t = setInterval(go, 20000); return () => clearInterval(t);
  }, []);
  if (!s) return <div className="ledger"><div className="section"><span className="mono-label">{err || 'Reading Hedera testnet'}</span></div></div>;
  const m = s.market, a = s.agent, pool = s.pool, g = s.guardrails;
  const [q1, q2] = ['Will HBAR/USD be at or above', `$${m.strike} at ${new Date(m.expiry * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC?`];
  const rows = [
    { asset: 'HBAR/USD', question: 'Predera pool vs this model', strike: '$' + m.strike, expiry: new Date(m.expiry * 1000).toISOString().slice(0, 10), odds: pool?.p ?? null, modelP: a?.p ?? null, active: true },
    ...s.venues.map(v => ({ asset: v.asset + '/USD', question: 'Prism: ' + v.question.replace(/^Will /, ''), strike: '$' + v.strike.toLocaleString(), expiry: new Date(v.expiry * 1000).toISOString().slice(0, 10), odds: v.odds as number | null, modelP: v.modelP as number | null, active: false })),
  ];
  const copy = () => { const t = `TOPIC ${s.topic?.id} | SEQUENCE ${s.ruling?.seq ?? ''}`; navigator.clipboard?.writeText(t).finally(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); };
  const ev: [string, Ref | null, string][] = [
    ['Create tx', s.evidence.createTx, 'Predera market ' + m.id],
    ['Pool open tx', s.evidence.poolOpenTx, 'SaucerSwap V1 YES/NO'],
    ['Swaps (SaucerSwap V1)', pool ? { id: pool.pair, url: pool.pairUrl } : null, ''],
    ['Approval memo', s.evidence.approvalMemoTx, 'owner transfer carrying the approval'],
    ['Liquidity removal', s.evidence.liquidityRemovalTx, 'widen or pull'],
    ['Quote pull and restore', s.topic ? { id: 'TOPIC ' + s.topic.id, url: s.topic.url } : null, ''],
  ];
  return (
    <>
      <div className="frame-rule frame-rule--left" aria-hidden="true" /><div className="frame-rule frame-rule--right" aria-hidden="true" />
      <div className="ledger">
        <header className="site-header">
          <a href="#top" className="brand" aria-label="Prism Maker home">
            <span className="brand-mark" aria-hidden="true"><svg width="44" height="20" viewBox="0 0 44 20" fill="none"><polygon points="11,0 22,20 0,20" fill="#161513" /><rect x="26" y="14" width="18" height="6" fill="#161513" /></svg></span>
            <span className="wordmark">Prism Maker</span>
          </a>
          <p className="header-purpose">An autonomous market maker for Hedera prediction markets.</p>
          <div className="network-badge">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" /></svg>
            <span className="mono-label">Hedera testnet</span>
          </div>
          <nav className="header-links" aria-label="Primary links">
            <a className="header-link" href={pool?.pairUrl ?? m.contractUrl} {...ext}>HashScan contract</a>
            {s.topic && <a className="header-link" href={s.topic.url} {...ext}>HCS topic</a>}
            <a className="header-link" href="https://github.com/kamalbuilds/prism-maker" {...ext}>GitHub</a>
          </nav>
        </header>

        <main id="top">
          <section className="market-section" aria-labelledby="market-question-heading">
            <div className="market-meta-top">
              <span className="mono-label">Predera market {m.id} · Settles from Chainlink feed</span>
              <span className="mono-label">SaucerSwap V1 pair · {pool?.pair ?? 'liquidity pulled'}</span>
            </div>
            <h1 id="market-question-heading" className="market-question">
              <span className="question-line"><span>{q1}</span></span>
              <span className="question-line"><span>{q2}</span></span>
            </h1>
            <div className="market-strip">
              <div className="market-fact"><span className="mono-label">Strike</span><div className="market-fact-val"><span className="slot">${m.strike}</span></div></div>
              <div className="market-fact"><span className="mono-label">Expiry countdown</span><div className="market-fact-val"><span className="slot">{countdown(m.expiry)}</span><span className="mono-label">{utc(m.expiry)}</span></div></div>
              <div className="market-fact"><span className="mono-label">YES stake / Token</span><div className="market-fact-val"><span className="slot">{m.yesPool.toFixed(1)} HBAR</span><a className="token-link" href={m.yesToken} {...ext}>{m.yesToken.split('/').pop()}</a></div></div>
              <div className="market-fact"><span className="mono-label">NO stake / Token</span><div className="market-fact-val"><span className="slot">{m.noPool.toFixed(1)} HBAR</span><a className="token-link" href={m.noToken} {...ext}>{m.noToken.split('/').pop()}</a></div></div>
            </div>
          </section>

          <section className="quote-section" aria-labelledby="quote-now-heading">
            <div className="quote-bar">
              <h2 id="quote-now-heading" className="quote-bar-title">Quote now</h2>
              <div className="state-chip" aria-label="Quote state"><span>State:</span><span className="slot slot--signal">{s.quoteState}</span></div>
            </div>
            <div className="quote-numbers">
              <div className="quote-cell"><div className="quote-cell-head"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><polygon points="5,1 9,9 1,9" fill="#161513" /></svg><span className="mono-label">YES Bid</span></div><div className="quote-cell-val"><span className="slot slot--lg">{pool ? p3(pool.bid) : 'pulled'}</span></div></div>
              <div className="quote-cell"><div className="quote-cell-head"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><polygon points="5,1 9,9 1,9" fill="none" stroke="#161513" strokeWidth="1.2" /></svg><span className="mono-label">YES Ask</span></div><div className="quote-cell-val"><span className="slot slot--lg">{pool ? p3(pool.ask) : 'pulled'}</span></div></div>
              <div className="quote-cell"><div className="quote-cell-head"><span className="mono-label">Pool Mid</span></div><div className="quote-cell-val"><span className="slot slot--lg">{pool ? p3(pool.p) : 'n/a'}</span></div></div>
              <div className="quote-cell"><div className="quote-cell-head"><span className="mono-label">Depth rYes / rNo</span></div><div className="quote-cell-val"><span className="slot">{pool ? pool.rYes.toFixed(2) : '0.00'}</span> / <span className="slot">{pool ? pool.rNo.toFixed(2) : '0.00'}</span></div></div>
            </div>
            <div className="scale-band" role="img" aria-label="Probability scale from 0 to 1 with the agent estimate and the pool price">
              <div className="scale-wrap">
                <div className="scale-baseline" />
                <div className="scale-ticks" aria-hidden="true">{['0.00', '0.25', '0.50', '0.75', '1.00'].map(t => <div key={t} className="scale-tick"><span className="scale-tick-label">{t}</span></div>)}</div>
                {a && <div className="scale-marker scale-marker--agent" style={{ left: pc(a.p) + '%' }}><div className="marker-caption marker-caption--above"><span>AGENT</span><span className="slot">{p3(a.p)}</span></div><div className="marker-dot marker-dot--agent"><span className="marker-tick" /></div></div>}
                {pool && <div className="scale-marker scale-marker--pool" style={{ left: pc(pool.p) + '%' }}><div className="marker-dot"><span className="marker-tick" /></div><div className="marker-caption"><span>POOL</span><span className="slot">{p3(pool.p)}</span></div></div>}
              </div>
            </div>
          </section>

          <section className="two-col" aria-labelledby="estimate-heading">
            <div className="two-col-left"><h2 id="estimate-heading" className="section-heading">Estimate breakdown</h2></div>
            <div className="two-col-right">
              {a ? <div className="breakdown-grid">
                {([['Agent probability', p3(a.p)], ['Model probability', p3(a.pModel)], ['Sigma', p3(a.sigma)], ['News shift', (a.newsShift >= 0 ? '+' : '') + p3(a.newsShift)], ['Prism market odds', p3(a.prism)], ['Half-spread', p3(a.half)], ['Spot', '$' + a.spot]] as [string, string][]).map(([k, v]) => <div className="breakdown-row" key={k}><span className="mono-label">{k}</span><span className="slot">{v}</span></div>)}
                <div className="breakdown-row"><span className="mono-label">Inventory</span><span><span className="slot">{a.inventoryHbar.toFixed(2)}</span> <span className="mono-label">HBAR</span></span></div>
              </div> : <p className="empty-note">Waiting for the first estimate on the topic.</p>}
            </div>
          </section>

          <section className="table-section" aria-labelledby="venues-heading">
            <div className="table-head-row"><h2 id="venues-heading" className="section-heading">Prism market vs the model</h2><span className="mono-label">Live venue comparison</span></div>
            <div className="table-wrap"><table className="ledger-table">
              <thead><tr><th>Asset</th><th>Question</th><th>Strike</th><th>Expiry</th><th>Market odds</th><th>Model prob.</th><th>Gap</th></tr></thead>
              <tbody>{rows.map(r => <tr key={r.question} className={'reveal-row' + (r.active ? ' venue-active' : '')}>
                <td>{r.asset}</td><td>{r.question}</td><td className="mono-val">{r.strike}</td><td className="mono-val">{r.expiry}</td>
                <td><span className="slot">{p3(r.odds)}</span></td><td><span className="slot">{p3(r.modelP)}</span></td>
                <td><span className="slot">{r.odds != null && r.modelP != null ? (r.odds - r.modelP >= 0 ? '+' : '') + (r.odds - r.modelP).toFixed(3) : 'n/a'}</span></td></tr>)}</tbody>
            </table></div>
          </section>

          <section className="two-col" aria-labelledby="ruling-heading">
            <div className="two-col-left"><h2 id="ruling-heading" className="section-heading">Latest risk desk ruling</h2></div>
            <div className="two-col-right">{s.ruling ? <div className="ruling-box">
              <div className="ruling-verdict-row"><div className="verdict-tag"><span>Verdict:</span><span className="slot">{s.ruling.verdict.toUpperCase()}</span></div><span className="mono-label">Approve or veto before chain</span></div>
              <p className="ruling-text"><span className="slot">{s.ruling.reason}</span></p>
              <div className="ruling-footer">
                <div className="ruling-hcs"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" /></svg><div className="mono-val"><div>TOPIC {s.topic?.id}</div><div>SEQUENCE <span className="slot">{s.ruling.seq}</span></div></div></div>
                <button type="button" className="btn-control" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
              </div></div> : <p className="empty-note">The desk has not vetoed an action yet.</p>}</div>
          </section>

          <section className="log-section" aria-labelledby="log-heading">
            <div className="three-col-head"><h2 id="log-heading" className="section-heading">Decision log read from HCS</h2><span className="mono-label mono-label--wide">Reverse chronological</span><span className="mono-label">Topic {s.topic?.id} · {Object.values(s.counts).reduce((x, y) => x + y, 0)} decisions written with their reasons</span></div>
            <ol className="log-list">{s.log.filter(l => l.t !== 'estimate').slice(0, 40).map(l => (
              <li className="log-row reveal-row" key={l.seq}>
                <span className="mono-val"><span className="slot">#{l.seq}</span></span>
                <span className="mono-val"><span className="slot">{hhmmss(l.at)}</span></span>
                <span className={'action-badge ' + (BADGE[l.t] ?? '')}>{l.t}</span>
                <span className="log-reason"><span className="slot">{l.reason}</span></span>
                <a className="log-tx-link" href={l.data?.hashscan ?? l.link} {...ext}>HashScan tx</a>
              </li>))}</ol>
          </section>

          {g && <section className="guardrails-section" aria-labelledby="guardrails-heading">
            <div className="three-col-head"><h2 id="guardrails-heading" className="section-heading">Guardrails as logged at start</h2><span className="mono-label">Hard limits</span><span className="mono-label">Written to HCS before the first quote</span></div>
            <div className="gauges-grid">
              <Gauge label="Per-action cap" used={s.usage.perActionUsedHbar} cap={g.limits.perActionCapHbar} />
              <Gauge label="Daily cap" used={s.usage.dailyUsedHbar} cap={g.limits.dailyCapHbar} />
              <Gauge label="Owner approval above" used={s.usage.approvalUsedHbar} cap={g.limits.approvalAboveHbar} />
              <Gauge label="Inventory cap" used={Math.abs(a?.inventoryHbar ?? 0)} cap={g.limits.invCapHbar} />
            </div>
            <p className="empty-note">Widen at sigma {g.quote.widenSigma}, pull at {g.quote.pullSigma}. News costs {Number(g.x402.priceTinybar) / 1e8} HBAR a call, capped at {Number(g.x402.perPaymentCapTinybar) / 1e8} per payment and {g.x402.dailyCapHbar} HBAR a day. Risk desk model {g.riskDesk}.</p>
          </section>}

          <section className="evidence-section" aria-labelledby="evidence-heading">
            <div className="three-col-head"><h2 id="evidence-heading" className="section-heading">Evidence</h2><span className="mono-label">On Hedera</span><span className="mono-label">Transactions and HCS records</span></div>
            <ul className="evidence-list">{ev.filter(e => e[1]).map(([label, r]) => <li key={label}><a className="evidence-row" href={r!.url ?? '#'} {...ext}><span className="evidence-label">{label}</span><span className="evidence-val"><span className="slot">{short(r!.id)}</span></span></a></li>)}</ul>
            <div className="news-desk-bar"><span className="mono-label">Paid news desk: /api/news returns 402 until paid with {g ? Number(g.x402.priceTinybar) / 1e8 : 0.05} HBAR on hedera:testnet</span><a className="btn-control" href="/api/news" {...ext}>Inspect /api/news (402)</a></div>
          </section>
        </main>

        <footer className="site-footer"><span>Prism Maker · Hedera testnet</span><a href="#top" className="header-link">Back to top &uarr;</a></footer>
      </div>
    </>
  );
}
