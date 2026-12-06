import { useEffect, useRef, useState } from 'react';
import { GROUPS, KIND, detailOf, hhmmss, kindOf, type Group, type Log, type State } from './model';
import { Chip, ExtLink, Panel } from './ui';

export function Tape({ s, fresh, focus, onFocused }: { s: State; fresh: Set<number>; focus: number | null; onFocused: () => void }) {
  const [group, setGroup] = useState<Group>('all');
  const [open, setOpen] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (focus == null) return;
    setGroup('all'); setOpen(focus);
    requestAnimationFrame(() => { list.current?.querySelector('[data-seq="' + focus + '"]')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); onFocused(); });
  }, [focus, onFocused]);
  const rows = s.log.filter(l => group === 'all' || KIND[kindOf(l)].group === group);
  const count = (g: Group) => (g === 'all' ? s.log.length : s.log.filter(l => KIND[kindOf(l)].group === g).length);
  return (
    <Panel id="tape" className="tape" title="Decision tape" note={s.topic ? <>Every decision with its reason, read from HCS topic <span className="id">{s.topic.id}</span>.</> : 'Every decision with its reason, read from HCS.'} aside={s.topic ? <ExtLink href={s.topic.url}>Topic</ExtLink> : null}>
      <div className="tabs" role="tablist" aria-label="Filter decisions">
        {GROUPS.map(g => <button key={g.id} type="button" role="tab" aria-selected={group === g.id} className="tab" onClick={() => setGroup(g.id)}>{g.label}<span className="tab-n num">{count(g.id)}</span></button>)}
      </div>
      {rows.length === 0 ? <p className="empty">{s.log.length === 0 ? 'No decisions on the topic yet. The agent writes its first one before it quotes.' : 'None of the latest ' + s.log.length + ' decisions is in this group.'}</p> : (
        <ol ref={list} className="tlist">
          {rows.map(l => <Row key={l.seq} l={l} fresh={fresh.has(l.seq)} open={open === l.seq} toggle={() => setOpen(open === l.seq ? null : l.seq)} />)}
        </ol>
      )}
    </Panel>
  );
}

function Row({ l, fresh, open, toggle }: { l: Log; fresh: boolean; open: boolean; toggle: () => void }) {
  const kind = kindOf(l), d = detailOf(l), tx: string | undefined = l.data?.hashscan ?? l.data?.paid?.explorerUrl;
  return (
    <li className={'trow' + (fresh ? ' trow--new' : '') + (open ? ' trow--open' : '')} data-seq={l.seq}>
      <button type="button" className="trow-btn" aria-expanded={open} onClick={toggle}>
        <span className="trow-top"><span className="num trow-seq">#{l.seq}</span><span className="num trow-time">{hhmmss(l.at)}</span><Chip kind={kind} /></span>
        <span className="trow-reason">{l.reason}</span>
      </button>
      {open ? (
        <div className="trow-more">
          {d.rows.length ? <dl className="kv">{d.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl> : null}
          {d.text ? <blockquote className="rationale"><span className={'verdict verdict--' + (d.verdict === 'veto' ? 'stop' : 'ok')}>Risk desk {d.verdict}</span>{d.text}</blockquote> : null}
          <p className="links">{tx ? <ExtLink href={tx}>Transaction</ExtLink> : null}<ExtLink href={l.link}>HCS record</ExtLink>{l.mirror ? <ExtLink href={l.mirror}>Mirror node</ExtLink> : null}{d.proof ? <span className="id" title="sha256 of the ruling">{d.proof.slice(0, 10)}</span> : null}</p>
        </div>
      ) : null}
    </li>
  );
}
