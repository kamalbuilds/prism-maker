/** Minimal protobuf + gRPC-web codec: just the wire formats Prism's public API uses. */
export type Field = [no: number, wire: 'v' | 'b' | 'd' | 'f', val: bigint | Uint8Array | number];

const enc = new TextEncoder(), dec = new TextDecoder();
export const utf8 = (b: Uint8Array) => dec.decode(b);

export function varint(n: bigint | number): number[] {
  let v = BigInt(n); const o: number[] = [];
  while (v > 127n) { o.push(Number((v & 127n) | 128n)); v >>= 7n; }
  o.push(Number(v)); return o;
}
const tag = (no: number, wt: number) => varint((BigInt(no) << 3n) | BigInt(wt));

export type Enc = [no: number, kind: 'u' | 's' | 'b' | 'm', val: bigint | number | string | boolean | Uint8Array];
/** Encode scalar fields in field-number order. Zero-valued scalars are omitted, as proto3 does. */
export function encode(fields: Enc[]): Uint8Array {
  const out: number[] = [];
  for (const [no, k, v] of [...fields].sort((a, b) => a[0] - b[0])) {
    if (k === 'u') { if (BigInt(v as bigint) === 0n) continue; out.push(...tag(no, 0), ...varint(v as bigint)); }
    else if (k === 'b') { if (!v) continue; out.push(...tag(no, 0), 1); }
    else { const bytes = k === 's' ? enc.encode(v as string) : (v as Uint8Array); if (!bytes.length) continue; out.push(...tag(no, 2), ...varint(bytes.length), ...bytes); }
  }
  return Uint8Array.from(out);
}

function rv(b: Uint8Array, i: number): [bigint, number] {
  let r = 0n, s = 0n;
  for (;;) { const x = b[i++]; r |= BigInt(x & 127) << s; if (!(x & 128)) break; s += 7n; }
  return [r, i];
}
export function decode(b: Uint8Array): Field[] {
  const o: Field[] = []; let i = 0;
  while (i < b.length) {
    let t: bigint; [t, i] = rv(b, i);
    const no = Number(t >> 3n), wt = Number(t & 7n);
    if (wt === 0) { let v: bigint; [v, i] = rv(b, i); o.push([no, 'v', v]); }
    else if (wt === 2) { let l: bigint; [l, i] = rv(b, i); o.push([no, 'b', b.slice(i, i + Number(l))]); i += Number(l); }
    else if (wt === 1) { o.push([no, 'd', new DataView(b.buffer, b.byteOffset + i, 8).getFloat64(0, true)]); i += 8; }
    else if (wt === 5) { o.push([no, 'f', new DataView(b.buffer, b.byteOffset + i, 4).getFloat32(0, true)]); i += 4; }
    else throw new Error('unsupported wire type ' + wt);
  }
  return o;
}

export class GrpcError extends Error { constructor(public code: number, msg: string) { super(`grpc ${code}: ${msg}`); } }

/** Unary gRPC-web call. Returns the first data frame (empty array when the reply has none). */
export async function unary(host: string, path: string, body: Uint8Array): Promise<Uint8Array> {
  const f = new Uint8Array(5 + body.length);
  new DataView(f.buffer).setUint32(1, body.length); f.set(body, 5);
  const r = await fetch(`${host}/${path}`, { method: 'POST', headers: { 'content-type': 'application/grpc-web+proto', 'x-grpc-web': '1' }, body: f });
  if (!r.ok) throw new GrpcError(r.status, 'http ' + r.status);
  const buf = new Uint8Array(await r.arrayBuffer());
  let i = 0, data = new Uint8Array(0), status = 0, message = '';
  while (i < buf.length) {
    const flag = buf[i], len = new DataView(buf.buffer, buf.byteOffset + i + 1, 4).getUint32(0), p = buf.slice(i + 5, i + 5 + len); i += 5 + len;
    if (flag & 0x80) { for (const line of utf8(p).split(/\r?\n/)) { const [k, ...v] = line.split(':'); if (k.trim() === 'grpc-status') status = Number(v.join(':')); if (k.trim() === 'grpc-message') message = decodeURIComponent(v.join(':').trim()); } }
    else data = p;
  }
  if (status !== 0) throw new GrpcError(status, message);
  return data;
}
