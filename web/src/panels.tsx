import { build, newsOf, p3, shortId, signed, stamp, ago, dayUtc, hhmm, type State } from './model';
import { Chip, ExtLink, Meter, Num, Panel } from './ui';

const pct = (v: number) => Math.min(100, Math.max(0, v * 100)) + '%';

export function Board({ s }: { s: State }) {
  const pool = s.pool, a = s.agent, cap = s.guardrails?.limits.invCapHbar;
  if (!pool) {
    return (
      <Panel id="board" title="YES and NO quotes" note="Both sides are priced from the same pool.">
        <p className="empty">The quote is pulled. All liquidity is out of the pool, and the agent re-quotes when its uncertainty falls back under the restore line.</p>
      </Panel>
    );
  }
  const max = Math.max(pool.rYes, pool.rNo, 1e-9);
  return (
    <Panel id="board" title="YES and NO quotes" note="Priced at a 0.1 token clip through the SaucerSwap V1 pair. NO is one minus YES.">
      <table className="board">
        <thead><tr><th scope="col"><span className="sr">Side</span></th><th scope="col">Bid</th><th scope="col">Ask</th></tr></thead>
        <tbody>
          <tr><th scope="row"><i className="side side--yes" aria-hidden="true" />YES</th><td className="fig"><Num v={pool.bid} /></td><td className="fig"><Num v={pool.ask} /></td></tr>
          <tr><th scope="row"><i className="side side--no" aria-hidden="true" />NO</th><td className="fig"><Num v={1 - pool.ask} /></td><td className="fig"><Num v={1 - pool.bid} /></td></tr>
        </tbody>
      </table>
      <p className="board-note">Spread <span className="num">{(pool.ask - pool.bid).toFixed(3)}</span>{a ? <>, half-spread the agent defends <span className="num">{a.half.toFixed(3)}</span></> : null}</p>
      <div className="depth" role="group" aria-label="Pool depth in tokens">
        <div className="depth-row"><span>YES in pool</span><div className="bar"><div className="bar-fill bar-fill--yes" style={{ transform: 'scaleX(' + pool.rYes / max + ')' }} /></div><span className="num">{pool.rYes.toFixed(2)}</span></div>
        <div className="depth-row"><span>NO in pool</span><div className="bar"><div className="bar-fill bar-fill--no" style={{ transform: 'scaleX(' + pool.rNo / max + ')' }} /></div><span className="num">{pool.rNo.toFixed(2)}</span></div>
      </div>
      {a && cap ? <Meter label="Inventory skew" used={Math.abs(a.inventoryHbar)} cap={cap} /> : null}
    </Panel>
  );
}

export function Estimate({ s }: { s: State }) {
  const b = build(s);
  if (!b) return <Panel id="build" title="How the estimate is built"><p className="empty">Waiting for the first estimate on the topic.</p></Panel>;
  const rows = [
    { k: 'Model', sub: 'Spot $' + b.spot + (b.vol != null ? ', volatility ' + Math.round(b.vol * 100) + '% a year' : ''), from: 0, to: b.model, v: b.model, d: false },
    { k: 'Prism Market gap', sub: 'Pulled toward the second venue', from: b.model, to: b.model + b.venueGap, v: b.venueGap, d: true },
    { k: 'Paid news', sub: 'Headline tilt over x402', from: b.model + b.venueGap, to: b.p, v: b.news, d: true },
  ];
  return (
    <Panel id="build" title="How the estimate is built" note="The agent adds three terms. Its uncertainty sets how wide it quotes.">
      <ol className="steps">
        {rows.map(r => (
          <li key={r.k}>
            <div className="step-head"><span className="step-k">{r.k}</span><span className="num step-v">{r.d ? signed(r.v) : p3(r.v)}</span></div>
            <div className="track" aria-hidden="true"><i className="seg seg--base" style={{ left: 0, width: pct(Math.min(r.from, r.to)) }} /><i className={'seg ' + (r.d ? 'seg--delta' : 'seg--model')} style={{ left: pct(Math.min(r.from, r.to)), width: pct(Math.abs(r.to - r.from)) }} /></div>
            <p className="step-sub">{r.sub}</p>
          </li>
        ))}
        <li className="step-total">
          <div className="step-head"><span className="step-k">Agent estimate</span><span className="num step-v step-v--lg">{p3(b.p)}</span></div>
          <div className="track" aria-hidden="true"><i className="seg seg--total" style={{ left: 0, width: pct(b.p) }} /><i className="whisker" style={{ left: pct(b.p - b.sigma), width: pct(Math.min(1, b.p + b.sigma) - Math.max(0, b.p - b.sigma)) }} /></div>
          <p className="step-sub">Uncertainty ± <span className="num">{b.sigma.toFixed(3)}</span>{b.target != null ? <>, target after inventory skew <span className="num">{b.target.toFixed(3)}</span></> : null}</p>
        </li>
      </ol>
    </Panel>
  );
}

export function Markets({ s }: { s: State }) {
  const m = s.market, a = s.agent, pool = s.pool;
  const rows = [
    { key: 'p' + m.id, name: 'HBAR at or above $' + m.strike, sub: 'Predera market ' + m.id + ', closes ' + stamp(m.expiry), price: pool?.p ?? null, model: a?.p ?? null, role: 'quoted' as const },
    ...s.venues.map((v, i) => ({ key: 'v' + i, name: v.asset + ' at or above $' + v.strike.toLocaleString('en-US'), sub: 'Prism Market, closes ' + stamp(v.expiry), price: v.odds as number | null, model: v.modelP as number | null, role: 'watched' as const })),
  ];
  return (
    <Panel id="markets" title="Markets" note="The agent quotes one market and prices every Prism Market question against its own model.">
      <div className="twrap">
        <table className="mtable">
          <thead><tr><th scope="col">Market</th><th scope="col" className="r">Price</th><th scope="col" className="r">Model</th><th scope="col" className="r">Gap</th><th scope="col" className="mrole">Role</th></tr></thead>
          <tbody>
            {rows.map(r => {
              const gap = r.price != null && r.model != null ? r.price - r.model : null;
              return (
                <tr key={r.key} className={r.role === 'quoted' ? 'is-quoted' : undefined}>
                  <th scope="row"><span className="m-name">{r.name}</span><span className="m-sub">{r.sub}</span></th>
                  <td className="r"><span className="num">{p3(r.price)}</span></td><td className="r"><span className="num">{p3(r.model)}</span></td>
                  <td className="r"><span className="num">{gap == null ? '\u2013' : signed(gap)}</span></td>
                  <td className="mrole">{r.role === 'quoted' ? <Chip kind="restore">Quoted</Chip> : <span className="muted">Watched</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="board-note">Predera settles on schedule from a Chainlink price feed with Pyth as the fallback. <ExtLink href="https://github.com/kamalbuilds/prism-maker/blob/main/docs/SETTLEMENT.md">Settlement</ExtLink></p>
    </Panel>
  );
}

export function News({ s, now }: { s: State; now: number }) {
  const all = s.log.filter(l => l.t === 'news').map(newsOf);
  const price = s.guardrails ? Number(s.guardrails.x402.priceTinybar) / 1e8 : null;
  if (!all.length) return <Panel id="news" title="Paid news"><p className="empty">The agent has not bought a headline set yet.</p></Panel>;
  const n = all[0], rest = all.slice(1, 6);
  return (
    <Panel id="news" title="Paid news" note={price != null ? 'Each purchase costs ' + price + ' HBAR over x402 and tilts the estimate.' : 'Bought over x402 and tilted into the estimate.'} aside={<span className="muted num">{ago(n.at, now)}</span>}>
      <div className="news-lead">
        <p className="news-fig"><span className="key-l">Tilt</span><span className="num news-v">{signed(n.tilt, 2)}</span></p>
        <p className="news-fig"><span className="key-l">Event risk</span><span className="num news-v">{n.eventRisk.toFixed(3)}</span></p>
        {s.agent ? <p className="news-fig"><span className="key-l">Moved the estimate</span><span className="num news-v">{signed(s.agent.newsShift)}</span></p> : null}
      </div>
      <div className="news-body">
      <div>
      <ul className="heads">{n.headlines.slice(0, 6).map((h, i) => <li key={i}><span className="h-t">{h.title}</span>{h.source ? <span className="h-s">{h.source}</span> : null}</li>)}</ul>
      <p className="links">{n.payTx ? <ExtLink href={n.payTx}>Payment</ExtLink> : null}<ExtLink href={n.link}>HCS record #{n.seq}</ExtLink></p>
      </div>
      {rest.length ? (
        <table className="ntable">
          <caption className="sr">Earlier purchases</caption>
          <thead><tr><th scope="col">Earlier purchases</th><th scope="col" className="r">Tilt</th><th scope="col" className="r">Event risk</th></tr></thead>
          <tbody>{rest.map(r => <tr key={r.seq}><th scope="row"><a className="plain" href={r.link} target="_blank" rel="noopener noreferrer"><span className="num">#{r.seq}</span> <span className="muted">{ago(r.at, now)}</span></a></th><td className="r"><span className="num">{signed(r.tilt, 2)}</span></td><td className="r"><span className="num">{r.eventRisk.toFixed(3)}</span></td></tr>)}</tbody>
        </table>
      ) : <span />}
      </div>
    </Panel>
  );
}

export function RiskDesk({ s }: { s: State }) {
  const rulings = s.log.filter(l => l.data?.risk?.verdict);
  const agreed = rulings.filter(l => l.data.risk.verdict === 'agree').length, vetoed = rulings.length - agreed;
  const r = s.ruling;
  return (
    <Panel id="risk" title="Risk desk" note={s.guardrails ? 'A second model (' + s.guardrails.riskDesk + ') approves or vetoes each move before it reaches the chain.' : 'A second model approves or vetoes each move before it reaches the chain.'}>
      <div className="news-lead">
        <p className="news-fig"><span className="key-l">Agreed</span><span className="num news-v">{agreed}</span></p>
        <p className="news-fig"><span className="key-l">Vetoed</span><span className="num news-v">{vetoed}</span></p>
        <p className="news-fig"><span className="key-l">Refusals</span><span className="num news-v">{s.counts.refusal ?? 0}</span></p>
      </div>
      {r ? <blockquote className="rationale"><span className="verdict verdict--stop">Latest veto #{r.seq}</span>{r.reason}</blockquote> : <p className="empty">The desk has not vetoed a move yet.</p>}
      {r ? <p className="links"><ExtLink href={r.link}>HCS record</ExtLink></p> : null}
    </Panel>
  );
}

export function Limits({ s }: { s: State }) {
  const g = s.guardrails, a = s.agent;
  if (!g) return <Panel id="limits" title="Limits"><p className="empty">The agent writes its limits to the topic when it starts.</p></Panel>;
  const top = 0.4, q = g.quote;
  return (
    <Panel id="limits" title="Limits" note="Hard limits the agent logged to HCS before its first quote.">
      <div className="meters">
        <Meter label="Per action" used={s.usage.perActionUsedHbar} cap={g.limits.perActionCapHbar} />
        <Meter label="Today" used={s.usage.dailyUsedHbar} cap={g.limits.dailyCapHbar} />
        <Meter label="Owner approval" used={s.usage.approvalUsedHbar} cap={Math.max(s.usage.approvalUsedHbar, g.limits.approvalAboveHbar) * 1.15} tick={g.limits.approvalAboveHbar} tickLabel={'line at ' + g.limits.approvalAboveHbar} />
        <Meter label="Inventory" used={Math.abs(a?.inventoryHbar ?? 0)} cap={g.limits.invCapHbar} />
      </div>
      <div className="sigma">
        <div className="sigma-head"><span>Uncertainty</span><span className="num">{a ? a.sigma.toFixed(3) : '\u2013'}</span></div>
        <div className="sigma-track" role="img" aria-label={'Uncertainty ' + (a ? a.sigma.toFixed(3) : 'unknown') + ', widen at ' + q.widenSigma + ', pull at ' + q.pullSigma}>
          {a ? <i className="sigma-fill" style={{ width: pct(a.sigma / top) }} /> : null}
          <i className="sigma-line sigma-line--widen" style={{ left: pct(q.widenSigma / top) }} /><i className="sigma-line sigma-line--pull" style={{ left: pct(q.pullSigma / top) }} />
        </div>
        <div className="sigma-lab"><span style={{ left: pct(q.widenSigma / top) }}>Widen {q.widenSigma}</span><span style={{ left: pct(q.pullSigma / top) }}>Pull {q.pullSigma}</span></div>
      </div>
      <p className="board-note">News spend is capped at {Number(g.x402.perPaymentCapTinybar) / 1e8} HBAR a payment and {g.x402.dailyCapHbar} HBAR a day.</p>
    </Panel>
  );
}

export function Proof({ s }: { s: State }) {
  const m = s.market, ev = s.evidence;
  const rows: [string, string, string | null][] = [
    ['Market created', ev.createTx.id, ev.createTx.url],
    ['Pool opened', ev.poolOpenTx.id, ev.poolOpenTx.url],
    ['Swap pair', s.pool?.pair ?? 'pulled', s.pool?.pairUrl ?? null],
    ['Owner approval memo', ev.approvalMemoTx?.id ?? '', ev.approvalMemoTx?.url ?? null],
    ['Liquidity removed', ev.liquidityRemovalTx?.id ?? '', ev.liquidityRemovalTx?.url ?? null],
    ['Decision topic', s.topic?.id ?? '', s.topic?.url ?? null],
    ['Decision topic, mirror node', s.topic?.id ?? '', s.topic?.mirror ?? null],
    ['Predera contract', m.contractUrl.split('/').pop() ?? '', m.contractUrl],
  ];
  return (
    <Panel id="proof" title="Proof on Hedera" note="Every row opens on HashScan or the mirror node.">
      <ul className="proof">
        {rows.filter(r => r[2]).map(([k, id, url]) => <li key={k}><a className="proof-row" href={url!} target="_blank" rel="noopener noreferrer"><span>{k}</span><span className="id">{shortId(id)}</span></a></li>)}
      </ul>
      <p className="board-note">The news desk answers HTTP 402 until it is paid in HBAR on hedera:testnet. <ExtLink href="/api/news">Inspect the 402</ExtLink></p>
    </Panel>
  );
}

const KV = ({ k, v }: { k: string; v: React.ReactNode }) => <div><dt>{k}</dt><dd className="num">{v}</dd></div>;

export function Record({ s, now }: { s: State; now: number }) {
  const b = s.scoreboard, h = s.heartbeat;
  if (!b) return <Panel id="record" title="Live record"><p className="empty">The scoreboard fills in once the agent has logged a cycle.</p></Panel>;
  return (
    <Panel id="record" title="Live record" note={'Counted from the decision topic and the pool, read ' + ago(b.asOf, now) + '.'}>
      <dl className="kv">
        <KV k="Fills against the quote" v={b.fills} />
        <KV k="News purchases" v={<>{b.newsPurchases} <span className="unit">{b.x402SpentHbar.toFixed(2)} HBAR over x402</span></>} />
        <KV k="Decisions on HCS" v={b.hcsMessages} />
        <KV k="Spread edge captured" v={<>{b.edgeCapturedHbar.toFixed(3)} <span className="unit">HBAR on {b.edgeVolumeHbar.toFixed(3)} HBAR of volume</span></>} />
        {h?.lastQuoteAt ? <KV k="Newest quote" v={<>{Math.max(0, Math.round(now - h.lastQuoteAt))} <span className="unit">s old, entry #{h.lastQuoteSeq}</span></>} /> : null}
      </dl>
      <p className="board-note">Edge is the fill price against the agent probability at fill time.</p>
    </Panel>
  );
}

export function CrossCheck({ s }: { s: State }) {
  const m = s.market, p = s.venues.find(v => v.asset === 'HBAR'), b = build(s), r = s.ruling;
  if (!p) return <Panel id="cross" title="Prism cross-check"><p className="empty">Prism Market lists no HBAR question right now.</p></Panel>;
  const rows: [string, string, string][] = [
    ['Strike', '$' + p.strike, '$' + m.strike],
    ['Expiry', dayUtc(p.expiry) + ', ' + hhmm(p.expiry) + ' UTC', dayUtc(m.expiry) + ', ' + hhmm(m.expiry) + ' UTC'],
    ['Crowd odds', p3(p.odds), p3(s.pool?.p)],
    ['Model on that strike', p3(p.modelP), p3(s.agent?.pModel)],
  ];
  return (
    <Panel id="cross" title="Prism cross-check" note="The two venues ask different questions, so the agent compares gaps, not prices.">
      <table className="xtable">
        <thead><tr><th scope="col"><span className="sr">Measure</span></th><th scope="col" className="r">Prism Market</th><th scope="col" className="r">Prism Maker</th></tr></thead>
        <tbody>{rows.map(([k, a, c]) => <tr key={k}><th scope="row">{k}</th><td className="r"><span className="num">{a}</span></td><td className="r"><span className="num">{c}</span></td></tr>)}</tbody>
      </table>
      <p className="board-note">Prism moves the estimate by <span className="num">{b ? signed(b.venueGap) : '\u2013'}</span> inside a capped blend. The risk desk vetoes the blend when the strikes disagree{r ? <>, as in <ExtLink href={r.link}>entry #{r.seq}</ExtLink></> : null}.</p>
    </Panel>
  );
}

export function Calibration({ s }: { s: State }) {
  const a = s.agent, g = s.guardrails;
  if (!a) return <Panel id="calibration" title="Calibration"><p className="empty">Waiting for the first estimate on the topic.</p></Panel>;
  const c = a.calibration, coin = 0.5 * 0.5;
  return (
    <Panel id="calibration" title="Calibration" note={'Brier score over ' + c.n + ' forecasts. The shrink factor k is ' + c.k + '.'}>
      <dl className="kv">
        <KV k="Estimate" v={<>{p3(a.p)} <span className="unit">{Math.round(a.confidence * 100)}% confidence</span></>} />
        <KV k="80% interval" v={p3(a.pLo) + ' to ' + p3(a.pHi)} />
        <KV k="Brier, calibrated" v={<>{c.brierCalibrated.toFixed(3)} <span className="unit">raw {c.brierRaw.toFixed(3)}, coin flip {coin.toFixed(3)}</span></>} />
        {g ? <KV k="Uncertainty" v={<>{a.sigma.toFixed(3)} <span className="unit">widen at {g.quote.widenSigma}, pull at {g.quote.pullSigma}</span></>} /> : null}
        {g ? <KV k="Inventory" v={<>{Math.abs(a.inventoryHbar).toFixed(2)} <span className="unit">of {g.limits.invCapHbar} HBAR</span></>} /> : null}
      </dl>
    </Panel>
  );
}
