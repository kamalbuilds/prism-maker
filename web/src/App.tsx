import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowClockwise } from '@phosphor-icons/react';
import { Chart } from './Chart';
import { Ruler } from './Ruler';
import { Tape } from './Tape';
import { Board, Calibration, CrossCheck, Estimate, Limits, Markets, News, Proof, Record, RiskDesk } from './panels';
import { KIND, ago, countdown, dayUtc, hhmm, hhmmss, kindOf, latestDecision, p3, quoteMode, series, stamp, type State } from './model';
import { Chip, ExtLink, Panel, ext } from './ui';

const REFRESH_MS = 20_000, RETRY_MS = 4_000;
const TABS = [['quote', 'Quote'], ['estimate', 'Estimate'], ['markets', 'Markets'], ['tape', 'Tape'], ['limits', 'Limits']] as const;

function useState_() {
  const [s, setS] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [readAt, setReadAt] = useState(0);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const seen = useRef<Set<number> | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/state', { signal: AbortSignal.timeout(30_000) }), j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error ?? 'HTTP ' + r.status);
      const next = j as State, ids = new Set(next.log.map(l => l.seq));
      if (seen.current) setFresh(new Set([...ids].filter(i => !seen.current!.has(i))));
      seen.current = ids;
      setS(next); setErr(''); setReadAt(Date.now() / 1000);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); if (!seen.current) setTimeout(load, RETRY_MS); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => {
    // the build-time read paints first; the live read replaces it the moment it lands
    fetch('/state.snapshot.json').then(r => (r.ok ? r.json() : null)).then((j: State | null) => { if (j?.log && !seen.current) { setS(prev => prev ?? { ...j, served: { source: 'snapshot', asOf: j.scoreboard?.asOf ?? 0 } }); setReadAt(j.scoreboard?.asOf ?? 0); } }).catch(() => {});
    load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t);
  }, [load]);
  return { s, err, readAt, fresh, busy, load };
}

function useNow(ms = 1000) { const [n, setN] = useState(() => Date.now() / 1000); useEffect(() => { const t = setInterval(() => setN(Date.now() / 1000), ms); return () => clearInterval(t); }, [ms]); return n; }

function useActive(ids: readonly string[]) {
  const [a, setA] = useState(ids[0]);
  useEffect(() => {
    const els = ids.map(i => document.getElementById(i)).filter(Boolean) as HTMLElement[];
    if (!els.length) return;
    const io = new IntersectionObserver(es => { const v = es.filter(e => e.isIntersecting).sort((x, y) => y.intersectionRatio - x.intersectionRatio)[0]; if (v) setA(v.target.id); }, { rootMargin: '-96px 0px -55% 0px', threshold: [0, 0.2, 0.6] });
    els.forEach(e => io.observe(e));
    return () => io.disconnect();
  });
  return a;
}

export default function App() {
  const { s, err, readAt, fresh, busy, load } = useState_();
  const now = useNow();
  const [picked, setPicked] = useState<number | null>(null);
  const clearPick = useCallback(() => setPicked(null), []);
  const active = useActive(TABS.map(t => t[0]));
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Prism Maker, top of page">
          <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true"><path d="M1 12H8" className="bm-beam" /><path d="M8 3L16 19H0z" className="bm-glass" transform="translate(5 0)" /><path d="M20 8L26 5" className="bm-yes" /><path d="M20 15L26 18" className="bm-no" /></svg>
          <span className="brand-name">Prism Maker</span>
        </a>
        <nav className="tabs tabs--nav" aria-label="Sections">
          {TABS.map(([id, label]) => <a key={id} href={'#' + id} className={'tab' + (id === 'tape' ? ' tab--phone' : '')} aria-current={active === id ? 'true' : undefined}>{label}</a>)}
        </nav>
        <div className="topbar-r">
          <span className="net"><i className="dot" aria-hidden="true" />Hedera testnet</span>
          {readAt ? <button type="button" className="refresh" onClick={load} aria-label="Read the chain again" title="Read the chain again"><ArrowClockwise size={14} weight="bold" className={busy ? 'spin' : undefined} aria-hidden="true" /><span className="num">Read {ago(readAt, now)}</span></button> : null}
        </div>
      </header>
      {err && s ? <p className="banner" role="alert">The last read failed ({err}). Showing the previous state from {ago(readAt, now)}.</p> : null}
      {!err && s?.served && s.served.source !== 'live' ? <p className="banner" role="status">Showing the {s.served.source === 'snapshot' ? 'build snapshot' : 'last good read'} from {hhmmss(s.served.asOf)}. The live chain read is catching up.</p> : null}
      {!s ? <Loading err={err} retry={load} /> : <Desk s={s} now={now} fresh={fresh} picked={picked} setPicked={setPicked} clearPick={clearPick} />}
      <footer className="foot"><span>Prism Maker on Hedera testnet</span><a href="https://github.com/kamalbuilds/prism-maker" {...ext}>Source on GitHub</a><a href="#top">Back to top</a></footer>
    </div>
  );
}

function Loading({ err, retry }: { err: string; retry: () => void }) {
  return (
    <main className="desk desk--loading" id="top" aria-busy={!err}>
      {err ? (
        <Panel title="The chain read failed" note={err}><button type="button" className="btn" onClick={retry}>Read again</button></Panel>
      ) : (
        <>
          <p className="loading-note" role="status">Reading Hedera testnet. The first read takes a few seconds.</p>
          <div className="sk sk--title" /><div className="sk sk--line" /><div className="sk sk--card" /><div className="sk sk--card" />
        </>
      )}
    </main>
  );
}

function Desk({ s, now, fresh, picked, setPicked, clearPick }: { s: State; now: number; fresh: Set<number>; picked: number | null; setPicked: (n: number) => void; clearPick: () => void }) {
  const m = s.market, a = s.agent, pool = s.pool, mode = quoteMode(s), last = latestDecision(s), pts = series(s.log);
  const venue = s.prism?.odds ?? null, target = s.log.find(l => typeof l.data?.targetP === 'number')?.data.targetP ?? null;
  const k = last ? KIND[kindOf(last)] : null;
  return (
    <main className="desk" id="top">
      <section className="head" aria-labelledby="h1">
        <div className="head-main">
          <h1 id="h1" className="title">Will HBAR/USD be at or above ${m.strike} on {dayUtc(m.expiry)}, {hhmm(m.expiry)} UTC?</h1>
          {last ? <p className="finding"><span className="num finding-ref">#{last.seq}</span><Chip kind={kindOf(last)} /><span className="finding-text">{last.reason}</span></p> : null}
        </div>
        <div className="head-r">
          <span className={'state state--' + mode.key}><i className="dot" aria-hidden="true" />{mode.label}</span>
          {mode.since ? <span className="muted state-since">since #{mode.since.seq}, {hhmmss(mode.since.at)}</span> : null}
          {s.topic ? <a className="btn btn--primary" href={s.topic.url} {...ext}>Read the topic on HashScan</a> : null}
          {s.topic ? <a className="btn" href={s.topic.mirror} {...ext}>Mirror node JSON</a> : null}
        </div>
        <dl className="strip">
          <div><dt>Strike</dt><dd className="num">${m.strike}</dd></div>
          <div><dt>HBAR spot</dt><dd className="num">{a ? '$' + a.spot : '\u2013'}</dd></div>
          <div><dt>Settles in</dt><dd className="num">{countdown(m.expiry, now)}<span className="sub"> {stamp(m.expiry)}</span></dd></div>
          <div><dt>YES staked</dt><dd className="num">{m.yesPool.toFixed(1)} <span className="unit">HBAR</span></dd></div>
          <div><dt>NO staked</dt><dd className="num">{m.noPool.toFixed(1)} <span className="unit">HBAR</span></dd></div>
          <div><dt>Market</dt><dd><ExtLink href={m.contractUrl}>Predera {m.id}</ExtLink></dd></div>
        </dl>
      </section>

      <div className="quote-row">
        <Panel id="quote" title="Where the agent sits" note={<>Shaded: the band the agent defends around its target{a ? <>, plus or minus <span className="num">{a.half.toFixed(3)}</span></> : null}. Blue bar: the executable bid to ask.</>}>
          {a ? <Ruler agent={a.p} model={a.pModel} pool={pool?.p ?? null} bid={pool?.bid ?? null} ask={pool?.ask ?? null} venue={venue} target={target} half={a.half} /> : <p className="empty">Waiting for the first estimate on the topic.</p>}
        </Panel>
        <Board s={s} />
      </div>

      <div className="est-row" id="estimate">
        <Estimate s={s} />
        <Panel id="history" title="Estimate against the pool over time" note="From the decision log. Select a mark to open its decision.">
          <Chart pts={pts} onPick={setPicked} picked={picked} />
        </Panel>
      </div>

      <News s={s} now={now} />
      <Markets s={s} />

      <div className="tape-slot"><Tape s={s} fresh={fresh} focus={picked} onFocused={clearPick} /></div>

      <div className="lim-row">
        <Limits s={s} />
        <RiskDesk s={s} />
        <Proof s={s} />
      </div>
      <div className="lim-row">
        <Record s={s} now={now} />
        <CrossCheck s={s} />
        <Calibration s={s} />
      </div>
      <span className="sr" aria-hidden="true">{k?.label}{p3(a?.p)}</span>
    </main>
  );
}
