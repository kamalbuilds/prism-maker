export interface Log { seq: number; at: number; t: string; reason: string; link: string; mirror?: string | null; data: any }
export interface Ref { id: string; url: string | null }
export interface State {
  market: { id: string; question: string; strike: number; expiry: number; yesPool: number; noPool: number; contractUrl: string; yesToken: string; noToken: string };
  pool: { pair: string; p: number; bid: number; ask: number; rYes: number; rNo: number; pairUrl: string } | null;
  agent: { p: number; sigma: number; pModel: number; prism: number | null; newsShift: number; inventoryHbar: number; half: number; spot: number; confidence: number; pLo: number; pHi: number; calibration: { k: number; brierRaw: number; brierCalibrated: number; n: number } } | null;
  scoreboard: { fills: number; newsPurchases: number; x402SpentHbar: number; hcsMessages: number; edgeCapturedHbar: number; edgeFills: number; edgeVolumeHbar: number; asOf: number } | null;
  heartbeat: { ageSec: number; lastQuoteAt: number | null; lastQuoteSeq: number; fresh: boolean } | null;
  served?: { source: 'live' | 'last-good' | 'snapshot'; asOf: number; reason?: string };
  prism: { question: string; odds: number; modelP: number } | null;
  venues: { asset: string; question: string; strike: number; expiry: number; odds: number; modelP: number }[];
  guardrails: { limits: { perActionCapHbar: number; dailyCapHbar: number; approvalAboveHbar: number; invCapHbar: number }; quote: { widenSigma: number; pullSigma: number; widenBps: number }; x402: { dailyCapHbar: number; perPaymentCapTinybar: string; priceTinybar: string }; riskDesk: string } | null;
  usage: { perActionUsedHbar: number; dailyUsedHbar: number; approvalUsedHbar: number };
  quoteState: string;
  evidence: { createTx: Ref; poolOpenTx: Ref; approvalMemoTx: Ref | null; liquidityRemovalTx: Ref | null };
  ruling: { seq: number; at: number; reason: string; verdict: string; link: string } | null;
  topic: { id: string; url: string; mirror: string } | null;
  log: Log[];
  /** Every fill, stop, pull, restore and paid news entry on the topic, newest first, beside the latest 60 in log. */
  notable?: Log[];
  rulings?: { agreed: number; vetoed: number };
  counts: Record<string, number>;
}

export type Tone = 'neutral' | 'stop' | 'caution';
export type Kind = 'hold' | 'requote' | 'fill' | 'veto' | 'refusal' | 'widen' | 'pull' | 'restore' | 'approval' | 'news' | 'start';
export type Group = 'key' | 'all' | 'moves' | 'fills' | 'stops' | 'news';

export const KIND: Record<Kind, { label: string; tone: Tone; group: Group }> = {
  hold: { label: 'Hold', tone: 'neutral', group: 'moves' },
  requote: { label: 'Re-quote', tone: 'neutral', group: 'moves' },
  fill: { label: 'Fill', tone: 'neutral', group: 'fills' },
  veto: { label: 'Veto', tone: 'stop', group: 'stops' },
  refusal: { label: 'Refusal', tone: 'stop', group: 'stops' },
  widen: { label: 'Widen', tone: 'caution', group: 'moves' },
  pull: { label: 'Pull', tone: 'caution', group: 'moves' },
  restore: { label: 'Restore', tone: 'neutral', group: 'moves' },
  approval: { label: 'Needs owner', tone: 'caution', group: 'stops' },
  news: { label: 'Paid news', tone: 'neutral', group: 'news' },
  start: { label: 'Start', tone: 'neutral', group: 'moves' },
};
const KEY = new Set<Kind>(['fill', 'veto', 'refusal', 'approval', 'pull', 'widen', 'restore', 'news']);
export const GROUPS: { id: Group; label: string }[] = [
  { id: 'key', label: 'Key' }, { id: 'all', label: 'All' }, { id: 'moves', label: 'Moves' }, { id: 'fills', label: 'Fills' }, { id: 'stops', label: 'Stops' }, { id: 'news', label: 'News' },
];

/** The agent logs a widen as t "pull" with op WIDEN; the op is the truth. */
export function kindOf(l: Log): Kind {
  switch (l.t) {
    case 'estimate': return 'hold';
    case 'quote': return 'requote';
    case 'fill': return 'fill';
    case 'veto': return 'veto';
    case 'refusal': return 'refusal';
    case 'restore': return 'restore';
    case 'approval': return 'approval';
    case 'news': return 'news';
    case 'boot': return 'start';
    case 'pull': return l.data?.op === 'PULL' ? 'pull' : 'widen';
    default: return 'hold';
  }
}

export const inGroup = (k: Kind, g: Group) => (g === 'all' ? true : g === 'key' ? KEY.has(k) : KIND[k].group === g);

/** Tape rows: the latest log window plus every notable entry on the topic, newest first. */
export function tapeRows(s: State): Log[] {
  const by = new Map<number, Log>();
  for (const l of [...(s.notable ?? []), ...s.log]) by.set(l.seq, l);
  return [...by.values()].sort((a, b) => b.seq - a.seq);
}

/** A tab's counter, read from the topic-wide counts so it equals what the page's record says. */
export const groupCount = (s: State, g: Group) => Object.entries(s.counts).reduce((n, [t, c]) => n + (inGroup(kindOf({ t, data: null } as Log), g) ? c : 0), 0);

export interface Run { l: Log; n: number; from: number; note: string }
/** Consecutive Hold or paid news rows become one row with a count, and Start rows that repeat the same limits fold into the newest. The row held open is never folded. */
export function fold(rows: Log[], keep: number | null): Run[] {
  const out: Run[] = [], starts = new Map<string, Run>();
  for (const l of rows) {
    const k = kindOf(l), prev = out[out.length - 1];
    if (k === 'start' && l.seq !== keep) {
      const sig = JSON.stringify(l.data?.limits ?? null), head = starts.get(sig);
      if (head) { head.n++; head.from = l.seq; head.note = head.n + ' starts, same limits'; continue; }
      const run = { l, n: 1, from: l.seq, note: '' }; starts.set(sig, run); out.push(run); continue;
    }
    if ((k === 'hold' || k === 'news') && prev && kindOf(prev.l) === k && l.seq !== keep && prev.l.seq !== keep) {
      prev.n++; prev.from = l.seq; prev.note = prev.n + (k === 'hold' ? ' holds' : ' purchases') + ', #' + prev.from + ' to #' + prev.l.seq; continue;
    }
    out.push({ l, n: 1, from: l.seq, note: '' });
  }
  return out;
}

export interface Pt { seq: number; at: number; kind: Kind; reason: string; agent: number | null; pool: number | null; venue: number | null; sigma: number | null; carried: boolean }

/** One point per logged decision that carries an estimate or a fill, oldest first. Paid news carries the last known values forward (carried) so it can sit on the time axis without bending the lines. */
export function series(log: Log[]): Pt[] {
  const out: Pt[] = [];
  for (const l of [...log].sort((a, b) => a.at - b.at || a.seq - b.seq)) {
    const d = l.data, e = d?.estimate;
    const agent = typeof e?.p === 'number' ? e.p : l.t === 'fill' && typeof d?.p === 'number' ? d.p : null;
    const pool = typeof d?.pool?.p === 'number' ? d.pool.p : l.t === 'fill' && typeof d?.poolP === 'number' ? d.poolP : null;
    if (agent == null && pool == null) {
      const prev = out[out.length - 1];
      if (l.t === 'news' && prev) out.push({ ...prev, seq: l.seq, at: l.at, kind: 'news', reason: l.reason, carried: true });
      continue;
    }
    out.push({ seq: l.seq, at: l.at, kind: kindOf(l), reason: l.reason, agent, pool, venue: typeof e?.prism === 'number' ? e.prism : null, sigma: typeof e?.sigma === 'number' ? e.sigma : null, carried: false });
  }
  return out;
}

export type Mode = { key: 'quoting' | 'widened' | 'pulled'; label: string; since: Log | null };
/** The latest control decision wins: WIDEN, PULL or RESTORE. */
export function quoteMode(s: State): Mode {
  if (!s.pool) return { key: 'pulled', label: 'Pulled', since: null };
  const ctl = s.log.find(l => ['WIDEN', 'PULL', 'RESTORE'].includes(l.data?.op));
  if (ctl?.data.op === 'WIDEN') return { key: 'widened', label: 'Widened', since: ctl };
  if (ctl?.data.op === 'PULL') return { key: 'pulled', label: 'Pulled', since: ctl };
  return { key: 'quoting', label: 'Quoting', since: ctl ?? null };
}

/** The newest decision that says what the agent just did with its quote. */
export function latestDecision(s: State): Log | null {
  return s.log.find(l => l.t !== 'news' && l.t !== 'boot') ?? null;
}

export interface Build { model: number; venueGap: number; news: number; p: number; sigma: number; spot: number; vol: number | null; target: number | null; half: number }
/** p = model + venue gap + news, the three terms the estimator adds. The venue gap is whatever remains once model and news are removed. */
export function build(s: State): Build | null {
  const a = s.agent; if (!a) return null;
  const est = s.log.find(l => l.data?.estimate)?.data;
  return { model: a.pModel, venueGap: a.p - a.newsShift - a.pModel, news: a.newsShift, p: a.p, sigma: a.sigma, spot: a.spot, vol: est?.estimate?.vol ?? null, target: typeof est?.targetP === 'number' ? est.targetP : null, half: a.half };
}

export interface News { seq: number; at: number; link: string; hbar: number; tilt: number; eventRisk: number; headlines: { title: string; source: string }[]; payTx: string | null; payer: string | null }
export function newsOf(l: Log): News {
  const d = l.data ?? {};
  const heads: string[] = Array.isArray(d.headlines) ? d.headlines : [];
  return {
    seq: l.seq, at: l.at, link: l.link,
    hbar: Number(d.paid?.amountAtomic ?? 0) / 1e8, tilt: Number(d.tilt ?? 0), eventRisk: Number(d.eventRisk ?? 0),
    headlines: heads.map(h => { const i = h.lastIndexOf(' - '); return i > 0 ? { title: h.slice(0, i), source: h.slice(i + 3) } : { title: h, source: '' }; }),
    payTx: d.paid?.explorerUrl ?? null, payer: d.paid?.payer ?? null,
  };
}

export interface Detail { rows: [string, string][]; text?: string; verdict?: string; proof?: string }
const tok = (atomic: unknown) => (Number(atomic) / 1e8).toFixed(3);
const addr = (a: string) => (a.length > 14 ? a.slice(0, 6) + '\u2026' + a.slice(-4) : a);
/** What a tape row opens to. Every line comes from the logged record. */
export function detailOf(l: Log): Detail {
  const d = l.data ?? {}, rows: [string, string][] = [];
  const e = d.estimate, risk = d.risk;
  if (l.t === 'fill') {
    const inn = Number(d.yesIn) > 0 ? tok(d.yesIn) + ' YES in' : tok(d.noIn) + ' NO in', out = Number(d.noOut) > 0 ? tok(d.noOut) + ' NO out' : tok(d.yesOut) + ' YES out';
    rows.push(['Swap', inn + ', ' + out]);
    if (typeof d.poolP === 'number') rows.push(['Pool before', d.poolP.toFixed(3)]);
    if (typeof d.p === 'number') rows.push(['Agent estimate', d.p.toFixed(3)]);
    if (d.trader) rows.push(['Trader', addr(d.trader)]);
    return { rows };
  }
  if (l.t === 'news') {
    const n = newsOf(l);
    rows.push(['Paid', n.hbar.toFixed(2) + ' HBAR over x402'], ['Tilt', (n.tilt >= 0 ? '+' : '') + n.tilt.toFixed(2)], ['Event risk', n.eventRisk.toFixed(3)], ['Headlines', String(n.headlines.length)]);
    return { rows };
  }
  if (l.t === 'boot') {
    const q = d.limits;
    if (q) rows.push(['Per action', q.perActionCapHbar + ' HBAR'], ['Per day', q.dailyCapHbar + ' HBAR'], ['Owner approval above', q.approvalAboveHbar + ' HBAR'], ['Inventory cap', q.invCapHbar + ' HBAR']);
    return { rows };
  }
  if (d.op) rows.push(['Operation', String(d.op)]);
  if (typeof d.sizeHbar === 'number') rows.push(['Size', d.sizeHbar.toFixed(2) + ' HBAR']);
  if (typeof d.poolPBefore === 'number' && typeof d.poolPAfter === 'number') rows.push(['Pool price', d.poolPBefore.toFixed(3) + ' to ' + d.poolPAfter.toFixed(3)]);
  if (d.proposed) rows.push(['Proposed', d.proposed.op + ' ' + Number(d.proposed.sizeHbar).toFixed(2) + ' HBAR']);
  if (d.status) rows.push(['Status', String(d.status).replace('_', ' ')]);
  if (e) rows.push(['Agent', e.p.toFixed(3) + ' \u00b1 ' + e.sigma.toFixed(3)], ['Model', e.pModel.toFixed(3)]);
  if (typeof d.targetP === 'number') rows.push(['Target', d.targetP.toFixed(3)]);
  if (typeof d.half === 'number') rows.push(['Half-spread', d.half.toFixed(3)]);
  if (typeof d.inventoryHbar === 'number') rows.push(['Inventory', d.inventoryHbar.toFixed(2) + ' HBAR']);
  return { rows, text: risk?.rationale, verdict: risk?.verdict, proof: risk?.sha256 };
}

export const p3 = (x: number | null | undefined) => (x == null || Number.isNaN(x) ? '\u2013' : x.toFixed(3));
export const signed = (x: number, d = 3) => (x >= 0 ? '+' : '\u2212') + Math.abs(x).toFixed(d);
export const hhmm = (s: number) => new Date(s * 1000).toISOString().slice(11, 16);
export const hhmmss = (s: number) => new Date(s * 1000).toISOString().slice(11, 19) + 'Z';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayUtc = (s: number) => { const d = new Date(s * 1000); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); };
export const stamp = (s: number) => dayUtc(s) + ', ' + hhmm(s) + ' UTC';
export function countdown(exp: number, now: number): string {
  const s = Math.max(0, exp - now), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? d + 'd ' + h + 'h ' + m + 'm' : h + 'h ' + m + 'm';
}
export const ago = (s: number, now: number) => { const d = Math.max(0, Math.round(now - s)); return d < 90 ? d + 's ago' : d < 5400 ? Math.round(d / 60) + 'm ago' : d < 172800 ? Math.round(d / 3600) + 'h ago' : Math.round(d / 86400) + 'd ago'; };
export const shortId = (s: string) => (s.length > 22 ? s.slice(0, 10) + '\u2026' + s.slice(-6) : s);
