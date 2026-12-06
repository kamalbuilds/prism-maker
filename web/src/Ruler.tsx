import { useTween, useWidth } from './ui';

export interface RulerProps { agent: number; model: number; pool: number | null; bid: number | null; ask: number | null; venue: number | null; target: number | null; half: number }

const AX = 140, H = 286, PAD = 20;

function Tick({ y, name, p, anchor }: { y: number; name: string; p: number; anchor: number }) {
  const v = useTween(p);
  return (
    <g className="rl-label" style={{ transform: 'translateX(' + anchor + 'px)' }}>
      <text y={y - 20} className="rl-name" textAnchor="middle">{name}</text>
      <text y={y} className="rl-val" textAnchor="middle">{v.toFixed(3)}</text>
    </g>
  );
}

export function Ruler(p: RulerProps) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const W = Math.max(280, w);
  const known = [p.agent, p.model, p.pool, p.venue, p.bid, p.ask, p.target != null ? p.target - p.half : null, p.target != null ? p.target + p.half : null].filter((v): v is number => v != null);
  const span0 = Math.max(0.4, Math.max(...known) - Math.min(...known) + 0.24);
  const lo = Math.min(1 - span0, Math.max(0, Math.floor((((Math.min(...known) + Math.max(...known)) / 2) - span0 / 2) / 0.05) * 0.05)), hi = Math.min(1, lo + Math.ceil(span0 / 0.05) * 0.05);
  const ticks: number[] = []; for (let t = lo; t <= hi + 1e-9; t += 0.1) ticks.push(+t.toFixed(2));
  const x = (v: number) => PAD + Math.min(1, Math.max(0, (v - lo) / (hi - lo))) * (W - PAD * 2);
  const clampX = (px: number) => Math.min(W - 36, Math.max(36, px));
  const marks: { id: string; name: string; v: number; up: boolean; stem: number; ring: boolean; dash?: boolean; cls: string }[] = [
    { id: 'model', name: 'Model', v: p.model, up: true, stem: 104, ring: true, cls: 'rl-model' },
    { id: 'agent', name: 'Agent estimate', v: p.agent, up: true, stem: 52, ring: false, cls: 'rl-agent' },
  ];
  if (p.pool != null) marks.push({ id: 'pool', name: 'Pool price', v: p.pool, up: false, stem: 184, ring: false, cls: 'rl-pool' });
  if (p.venue != null) marks.push({ id: 'venue', name: 'Prism Market', v: p.venue, up: false, stem: 246, ring: true, dash: true, cls: 'rl-venue' });
  const zoneL = p.target != null ? x(p.target - p.half) : null, zoneR = p.target != null ? x(p.target + p.half) : null;
  const label = 'Probability ruler from ' + lo.toFixed(2) + ' to ' + hi.toFixed(2) + '. ' + marks.map(m => m.name + ' ' + m.v.toFixed(3)).join(', ') + (p.bid != null && p.ask != null ? '. Pool bid ' + p.bid.toFixed(3) + ' ask ' + p.ask.toFixed(3) : '');
  return (
    <div ref={ref} className="ruler">
      <svg width={W} height={H} viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label={label}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={10} y2={H - 10} className="rl-grid" />
            <text x={x(t)} y={AX + 18} className="rl-axis" textAnchor="middle">{t.toFixed(2)}</text>
          </g>
        ))}
        {zoneL != null && zoneR != null ? <rect x={Math.max(PAD, zoneL)} width={Math.max(0, Math.min(W - PAD, zoneR) - Math.max(PAD, zoneL))} y={AX - 12} height={24} className="rl-zone" /> : null}
        <line x1={PAD} x2={W - PAD} y1={AX} y2={AX} className="rl-axisline" />
        {p.bid != null && p.ask != null ? <rect x={x(p.bid)} width={Math.max(4, x(p.ask) - x(p.bid))} y={AX - 7} height={14} className="rl-band" /> : null}
        {marks.map(m => (
          <g key={m.id} className={'rl-mark ' + m.cls} style={{ transform: 'translateX(' + x(m.v) + 'px)' }}>
            <line x1={0} x2={0} y1={AX} y2={m.up ? AX - m.stem : m.stem} className="rl-stem" />
            <circle cx={0} cy={AX} r={m.ring ? 4.5 : 5.5} className={'rl-dot' + (m.ring ? ' rl-dot--ring' : '') + (m.dash ? ' rl-dot--dash' : '')} />
          </g>
        ))}
        {marks.map(m => {
          const cx = x(m.v), anchor = clampX(cx), y = m.up ? AX - m.stem - 8 : m.stem + 30;
          return <Tick key={m.id} y={y} name={m.name} p={m.v} anchor={anchor} />;
        })}
      </svg>
    </div>
  );
}
