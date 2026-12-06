import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';
import { KIND, type Kind } from './model';

export const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Eases a displayed figure toward its new value so a refresh shows what moved. */
export function useTween(v: number, ms = 600): number {
  const [x, setX] = useState(v);
  const from = useRef(v);
  useEffect(() => {
    if (reduced() || from.current === v) { from.current = v; setX(v); return; }
    const a = from.current, t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), cur = a + (v - a) * (1 - Math.pow(1 - k, 3));
      from.current = cur; setX(cur);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [v, ms]);
  return x;
}

export function Num({ v, d = 3, sign = false, unit }: { v: number; d?: number; sign?: boolean; unit?: string }) {
  const x = useTween(v);
  const t = sign ? (x >= 0 ? '+' : '\u2212') + Math.abs(x).toFixed(d) : x.toFixed(d);
  return <span className="num">{t}{unit ? <span className="unit"> {unit}</span> : null}</span>;
}

export function useWidth<T extends HTMLElement | SVGElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    setW(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function Chip({ kind, children }: { kind: Kind; children?: ReactNode }) {
  const k = KIND[kind];
  return <span className={'chip chip--' + k.tone}>{children ?? k.label}</span>;
}

export function ExtLink({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return <a className={'xlink ' + className} href={href} {...ext}>{children}<ArrowUpRight size={12} weight="bold" aria-hidden="true" /></a>;
}

export function Panel({ id, title, note, aside, children, className = '' }: { id?: string; title: string; note?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  const hid = id ? id + '-h' : undefined;
  return (
    <section id={id} className={'panel ' + className} aria-labelledby={hid}>
      <header className="panel-head">
        <div><h2 id={hid} className="panel-title">{title}</h2>{note ? <p className="panel-note">{note}</p> : null}</div>
        {aside ? <div className="panel-aside">{aside}</div> : null}
      </header>
      {children}
    </section>
  );
}

export function Meter({ used, cap, unit = 'HBAR', label, tick, tickLabel }: { used: number; cap: number; unit?: string; label: string; tick?: number; tickLabel?: string }) {
  const f = cap > 0 ? Math.min(1, Math.max(0, used / cap)) : 0;
  return (
    <div className="meter">
      <div className="meter-head"><span>{label}</span><span className="num">{used.toFixed(2)} <span className="unit">{tick != null ? unit + ', ' + tickLabel : 'of ' + cap + ' ' + unit}</span></span></div>
      <div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={cap} aria-valuenow={Number(used.toFixed(2))}><div className={'meter-fill' + (tick == null && f >= 0.8 ? ' meter-fill--hot' : '')} style={{ transform: 'scaleX(' + f + ')' }} />{tick != null ? <i className="meter-tick" style={{ left: Math.min(100, (tick / cap) * 100) + '%' }} /> : null}</div>
    </div>
  );
}
