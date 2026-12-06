import { useEffect, useState } from 'react';

interface Log { seq: number; at: number; t: string; reason: string; link: string; data: any }
interface State {
  market: { id: string; question: string; strike: number; expiry: number; yesPool: number; noPool: number; contractUrl: string; yesToken: string; noToken: string };
  pool: { p: number; bid: number; ask: number; rYes: number; rNo: number; pairUrl: string } | null;
  agent: { p: number; sigma: number; pModel: number; prism: number | null; newsShift: number; inventoryHbar: number; half: number; spot: number } | null;
  prism: { question: string; odds: number; modelP: number } | null;
  guardrails: { limits: { perActionCapHbar: number; dailyCapHbar: number; approvalAboveHbar: number; invCapHbar: number }; quote: { widenSigma: number; pullSigma: number; widenBps: number }; x402: { dailyCapHbar: number; perPaymentCapTinybar: string; priceTinybar: string }; riskDesk: string } | null;
  venues: { asset: string; question: string; strike: number; expiry: number; odds: number; modelP: number }[];
  topic: { id: string; url: string; mirror: string } | null;
  log: Log[]; counts: Record<string, number>;
}
const pct = (x: number) => (x * 100).toFixed(1) + '%';
const left = (x: number) => Math.max(0, Math.min(100, x * 100)) + '%';
const when = (s: number) => new Date(s * 1000).toISOString().slice(11, 19) + 'Z';

function Rail({ s }: { s: State }) {
  const { pool, agent, prism } = s;
  return (
    <section>
      <div className="rail" aria-label="probability rail">
        <div className="axis" />
        {[0, 25, 50, 75, 100].map(t => <div key={t} className="tick mono" style={{ left: t + '%' }}><span>{t}</span></div>)}
        {pool ? <div className="band" style={{ left: left(pool.bid), width: Math.max(0.4, (pool.ask - pool.bid) * 100) + '%' }} title="YES bid to ask at a 0.1 token clip" />
          : <div className="band off" style={{ left: left((agent?.p ?? 0.5) - 0.12), width: '24%' }} title="quotes pulled" />}
        {agent && <div className="mark agent" style={{ left: left(agent.p) }}><b className="mono">{pct(agent.p)}</b><br />agent p<i /></div>}
        {prism && <div className="mark prism" style={{ left: left(prism.odds) }}><i /><span className="mono"><b>{pct(prism.odds)}</b> Prism CLOB</span></div>}
      </div>
      <div className="legend"><span className="a">agent probability (blue)</span><span className="b">{pool ? 'YES bid to ask, quoted in the pool (red)' : 'quotes pulled: hatched band is the zone the agent will not quote'}</span><span className="p">Prism Market odds on a same-asset question (dashed)</span></div>
    </section>
  );
}

export default function App() {
  const [s, setS] = useState<State | null>(null), [err, setErr] = useState('');
  useEffect(() => {
    const go = () => fetch('/api/state').then(r => r.json()).then(j => (j.error ? setErr(j.error) : (setS(j), setErr('')))).catch(e => setErr(String(e)));
    go(); const t = setInterval(go, 20000); return () => clearInterval(t);
  }, []);
  if (!s) return <div className="wrap"><p className="sub">{err || 'reading Hedera testnet…'}</p></div>;
  const m = s.market, hours = Math.max(0, (m.expiry * 1000 - Date.now()) / 3.6e6);
  return (
    <div className="wrap">
      <header className="top"><h1>Prism Maker</h1><span className="meta mono">Hedera testnet · market {m.id} · log {s.topic?.id}</span></header>
      <p className="sub" style={{ marginTop: 8, maxWidth: '72ch' }}>An autonomous market maker. It quotes YES and NO, buys news over x402, can be vetoed by an LLM risk desk, and is held to the limits on the right. Every decision below is a Hedera consensus message.</p>
      <h2 style={{ border: 0, marginTop: 22, marginBottom: 0 }}>The market</h2>
      <p className="q">{m.question}</p>
      <p className="sub mono">{hours.toFixed(1)}h to expiry · YES stake {m.yesPool.toFixed(1)} HBAR · NO stake {m.noPool.toFixed(1)} HBAR · <a href={m.contractUrl}>contract</a> · <a href={m.yesToken}>YES token</a> · <a href={m.noToken}>NO token</a></p>
      <Rail s={s} />
      <div className="grid">
        <div>
          {(() => { const v = s.log.find(l => l.t === 'veto'); return v ? <div className="card ruling"><h2>Latest risk desk ruling: veto</h2><p>{v.reason}</p><p className="sub mono">#{v.seq} · {when(v.at)} · <a href={v.link}>consensus tx</a></p></div> : null; })()}
          <h2>Decision log, read from HCS ({s.log.length} latest of {Object.values(s.counts).reduce((a, b) => a + b, 0)})</h2>
          {s.log.length === 0 && <p className="empty">The agent has not written yet.</p>}
          {s.log.map(l => (
            <div className="entry" key={l.seq}>
              <span className="seq mono">#{l.seq}</span>
              <span className={'tag ' + l.t}>{l.t}</span>
              <div>
                <p>{l.reason}</p>
                <div className="links mono">
                  <span>{when(l.at)}</span>
                  <a href={l.link}>consensus tx</a>
                  {l.data?.hashscan && <a href={l.data.hashscan}>chain tx</a>}
                  {l.data?.paid?.explorerUrl && <a href={l.data.paid.explorerUrl}>x402 payment</a>}
                  {l.data?.risk?.model && <span>desk: {l.data.risk.verdict}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <aside>
          <div className="card">
            <h2>Quote now</h2>
            {s.pool ? <>
              <div className="big mono">{pct(s.pool.bid)} – {pct(s.pool.ask)}</div>
              <p className="sub">YES bid to ask at a 0.1 token clip. NO is {pct(1 - s.pool.ask)} – {pct(1 - s.pool.bid)}.</p>
              <div className="kv mono"><span>pool depth</span><span>{s.pool.rYes.toFixed(2)} YES · {s.pool.rNo.toFixed(2)} NO</span></div>
              <div className="kv"><span>pool</span><a href={s.pool.pairUrl}>SaucerSwap pair</a></div>
            </> : <p className="empty">Quotes are pulled. The agent re-quotes when its uncertainty falls back inside the limit.</p>}
          </div>
          {s.agent && <div className="card">
            <h2>Estimate</h2>
            <div className="kv mono"><span>p (YES)</span><span>{pct(s.agent.p)}</span></div>
            <div className="kv mono"><span>model alone</span><span>{pct(s.agent.pModel)}</span></div>
            <div className="kv mono"><span>news shift</span><span>{(s.agent.newsShift * 100).toFixed(1)} pts</span></div>
            <div className="kv mono"><span>uncertainty σ</span><span>{pct(s.agent.sigma)}</span></div>
            <div className="kv mono"><span>half spread</span><span>{pct(s.agent.half)}</span></div>
            <div className="kv mono"><span>inventory skew</span><span>{s.agent.inventoryHbar.toFixed(2)} HBAR</span></div>
            <div className="kv mono"><span>HBAR spot</span><span>${s.agent.spot}</span></div>
          </div>}
          {s.venues.length > 0 && <div className="card">
            <h2>Prism Market vs the model</h2>
            {s.venues.map(v => <div className="kv mono" key={v.question} title={v.question}><span>{v.asset} ≥ {v.strike.toLocaleString()}</span><span>{pct(v.odds)} · {pct(v.modelP)}</span></div>)}
            <p className="sub">Prism's CLOB odds, then this model's probability for the same strike and date.</p>
          </div>}
          {s.guardrails && <div className="card">
            <h2>Guardrails, as logged at start</h2>
            <div className="kv mono"><span>per action cap</span><span>{s.guardrails.limits.perActionCapHbar} HBAR</span></div>
            <div className="kv mono"><span>daily cap</span><span>{s.guardrails.limits.dailyCapHbar} HBAR</span></div>
            <div className="kv mono"><span>owner approval above</span><span>{s.guardrails.limits.approvalAboveHbar} HBAR</span></div>
            <div className="kv mono"><span>inventory cap</span><span>{s.guardrails.limits.invCapHbar} HBAR</span></div>
            <div className="kv mono"><span>widen / pull at σ</span><span>{s.guardrails.quote.widenSigma} / {s.guardrails.quote.pullSigma}</span></div>
            <div className="kv mono"><span>x402 news per call</span><span>{Number(s.guardrails.x402.priceTinybar) / 1e8} HBAR, cap {Number(s.guardrails.x402.perPaymentCapTinybar) / 1e8}</span></div>
            <div className="kv mono"><span>x402 news per day</span><span>{s.guardrails.x402.dailyCapHbar} HBAR</span></div>
            <div className="kv"><span>risk desk</span><span className="mono">{s.guardrails.riskDesk}</span></div>
          </div>}
          <div className="card">
            <h2>Evidence</h2>
            <div className="kv"><span>HCS topic</span><a href={s.topic?.url}>{s.topic?.id}</a></div>
            <div className="kv"><span>replay without this page</span><a href={s.topic?.mirror}>mirror node</a></div>
            {Object.entries(s.counts).map(([k, v]) => <div className="kv mono" key={k}><span>{k}</span><span>{v}</span></div>)}
          </div>
        </aside>
      </div>
      <footer>Every row above is a consensus message on Hedera testnet. The links open the transaction on HashScan.</footer>
    </div>
  );
}
