import { useMemo, useState } from 'react';
import { KIND, hhmm, hhmmss, p3, type Pt } from './model';
import { useWidth } from './ui';

const M = { l: 40, r: 112, t: 14, b: 84 };
const step = (n: number) => (n <= 0.2 ? 0.05 : 0.1);

export function Chart({ pts, onPick, picked }: { pts: Pt[]; onPick: (seq: number) => void; picked: number | null }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const W = Math.max(300, w), H = W < 520 ? 280 : 300;
  const g = useMemo(() => {
    if (pts.length < 2) return null;
    const vals = pts.flatMap(p => [p.agent, p.pool, p.venue]).filter((v): v is number => v != null);
    const lo = Math.max(0, Math.floor((Math.min(...vals) - 0.02) / 0.05) * 0.05), hi = Math.min(1, Math.ceil((Math.max(...vals) + 0.02) / 0.05) * 0.05);
    const t0 = pts[0].at, t1 = pts[pts.length - 1].at;
    return { lo, hi, t0, t1 };
  }, [pts]);
  if (!g) return <p className="empty">The chart starts once the agent has logged two estimates to the topic.</p>;
  const pw = W - M.l - M.r, ph = H - M.t - M.b;
  const X = (t: number) => M.l + ((t - g.t0) / Math.max(1, g.t1 - g.t0)) * pw, Y = (v: number) => M.t + (1 - (v - g.lo) / (g.hi - g.lo)) * ph;
  const real = pts.filter(p => !p.carried);
  const line = (key: 'agent' | 'venue') => real.filter(p => p[key] != null).map((p, i) => (i ? 'L' : 'M') + X(p.at).toFixed(1) + ' ' + Y(p[key]!).toFixed(1)).join('');
  const stepped = (() => { const q = real.filter(p => p.pool != null); return q.map((p, i) => (i ? 'H' + X(p.at).toFixed(1) + 'V' : 'M') + (i ? '' : X(p.at).toFixed(1) + ' ') + Y(p.pool!).toFixed(1)).join(''); })();
  const s = step(g.hi - g.lo), yt: number[] = []; for (let v = g.lo; v <= g.hi + 1e-9; v += s) yt.push(+v.toFixed(2));
  const span = g.t1 - g.t0, every = span > 4 * 3600 ? 3600 : span > 90 * 60 ? 1800 : 900, xt: number[] = [];
  for (let t = Math.ceil(g.t0 / every) * every; t <= g.t1; t += every) xt.push(t);
  const xtShown = xt.filter((_, i) => W >= 520 || i % 2 === 0);
  const last = pts[pts.length - 1];
  const cur = hover != null ? pts[hover] : last;
  const lastOf = (k: 'agent' | 'pool' | 'venue') => [...pts].reverse().find(p => p[k] != null);
  const ends = ([['agent', 'Agent'], ['pool', 'Pool'], ['venue', 'Prism']] as const).map(([k, n]) => { const p = lastOf(k); return p ? { k, n, y: Y(p[k]!), v: p[k]! } : null; }).filter(Boolean) as { k: string; n: string; y: number; v: number }[];
  ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
  const near = (px: number) => { let bi = 0, bd = Infinity; pts.forEach((p, i) => { const d = Math.abs(X(p.at) - px); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const laneY = H - M.b + 20;
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setHover(near(e.clientX - r.left)); };
  const onKey = (e: React.KeyboardEvent) => {
    const i = hover ?? pts.length - 1;
    if (e.key === 'ArrowLeft') { setHover(Math.max(0, i - 1)); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { setHover(Math.min(pts.length - 1, i + 1)); e.preventDefault(); }
    else if (e.key === 'Enter') onPick(pts[i].seq);
  };
  const k = KIND[cur.kind];
  return (
    <div ref={ref} className="chart">
      <p className="readout" aria-live="polite">
        <span className="num">#{cur.seq}</span><span className="num">{hhmmss(cur.at)}</span><span className={'chip chip--' + k.tone}>{k.label}</span>
        <span className="readout-v"><span className="key key--agent" />Agent <span className="num">{p3(cur.agent)}</span></span>
        <span className="readout-v"><span className="key key--pool" />Pool <span className="num">{p3(cur.pool)}</span></span>
        {cur.venue != null ? <span className="readout-v"><span className="key key--venue" />Prism <span className="num">{p3(cur.venue)}</span></span> : null}
      </p>
      <svg width={W} height={H} viewBox={'0 0 ' + W + ' ' + H} role="img" tabIndex={0} aria-label={'Agent estimate, pool price and Prism Market odds over the decision log, from ' + hhmm(g.t0) + ' to ' + hhmm(g.t1) + ' UTC. Arrow keys step through decisions.'}
        onPointerMove={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)}>
        {yt.map(v => <g key={v}><line x1={M.l} x2={M.l + pw} y1={Y(v)} y2={Y(v)} className="ch-grid" /><text x={M.l - 8} y={Y(v) + 4} className="ch-axis" textAnchor="end">{v.toFixed(2)}</text></g>)}
        {xtShown.map(t => <text key={t} x={X(t)} y={H - M.b + 68} className="ch-axis" textAnchor="middle">{hhmm(t)}</text>)}
        <path d={line('venue')} className="ch-venue" fill="none" />
        <path d={stepped} className="ch-pool" fill="none" />
        <path d={line('agent')} className="ch-agent" fill="none" />
        {hover != null ? <line x1={X(cur.at)} x2={X(cur.at)} y1={M.t} y2={H - M.b + 30} className="ch-cursor" /> : null}
        {ends.map(e => <text key={e.k} x={M.l + pw + 10} y={e.y + 4} className={'ch-end ch-end--' + e.k}>{e.n} {e.v.toFixed(3)}</text>)}
        {pts.map(p => {
          const kk = KIND[p.kind], x = X(p.at), on = picked === p.seq;
          const ly = kk.tone !== 'neutral' ? laneY : p.kind === 'fill' || p.kind === 'requote' || p.kind === 'restore' ? laneY + 18 : laneY + 34;
          const mark = p.kind === 'fill' ? <circle cx={x} cy={ly} r={3} className="ev ev--fill" />
            : kk.tone === 'stop' ? <rect x={x - 1.5} y={ly - 6} width={3} height={12} className="ev ev--stop" />
            : kk.tone === 'caution' ? <rect x={x - 1.5} y={ly - 6} width={3} height={12} className="ev ev--caution" />
            : p.kind === 'news' ? <path d={'M' + x + ' ' + (ly - 5) + 'l3.5 5l-3.5 5l-3.5 -5z'} className="ev ev--news" />
            : p.kind === 'requote' || p.kind === 'restore' ? <circle cx={x} cy={ly} r={3.5} className="ev ev--move" />
            : <rect x={x - 0.75} y={ly - 3} width={1.5} height={6} className="ev ev--hold" />;
          return <g key={p.seq} className={on ? 'ev-on' : undefined} onClick={() => onPick(p.seq)}><rect x={x - 5} y={ly - 9} width={10} height={18} fill="transparent" />{mark}</g>;
        })}
      </svg>
      <p className="legend" aria-hidden="true">
        <span><i className="lg lg--fill" />Fill</span><span><i className="lg lg--stop" />Veto or refusal</span><span><i className="lg lg--caution" />Widen, pull or owner approval</span><span><i className="lg lg--move" />Re-quote or restore</span><span><i className="lg lg--news" />Paid news</span><span><i className="lg lg--hold" />Hold</span>
      </p>
    </div>
  );
}
