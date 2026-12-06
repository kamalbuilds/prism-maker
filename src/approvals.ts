import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PublicKey } from '@hiero-ledger/sdk';
import { hederaNet, mirrorUrl } from './account.js';

// One file per network, so a testnet approval can never unlock a mainnet action.
const FILE = (process.env.APPROVALS_FILE || 'data/approvals.json').replace(/\.json$/, hederaNet() === 'testnet' ? '.testnet.json' : '.json');
export interface Approval { id: string; createdAt: number; digest: string; decision: Bound; status: 'pending' | 'approved' | 'rejected' | 'consumed'; signer?: string; signatureHex?: string; txId?: string; decidedAt?: number; consumedAt?: number; }
export interface Bound { marketId: string; op: string; sizeHbar: number; ts: number; }
/** The HashPack account allowed to approve on the network the agent runs on. */
export const ownerAccount = () => (hederaNet() === 'testnet' ? process.env.OWNER_TESTNET_ACCOUNT_ID : process.env.OWNER_ACCOUNT_ID)?.trim() || undefined;

const load = (): Approval[] => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : []);
const save = (a: Approval[]) => { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify(a, null, 1)); };

/** What the human actually signs: binds approval to this exact market, action, size and decision time. */
export const digestOf = (d: Bound, id: string) =>
  createHash('sha256').update(`${id}|${d.marketId}|${d.op}|${d.sizeHbar.toFixed(2)}|${d.ts}`).digest('hex');
export const approvalMessage = (id: string, digest: string) => `prism-maker approve ${id} ${digest}`;
/** HashPack path with no WalletConnect: the owner sends any amount to the operator with this memo (94 bytes, under Hedera's 100). */
export const approvalMemo = (id: string, digest: string) => approvalMessage(id, digest);

export interface MirrorTx { transaction_id: string; memo_base64: string; result: string; }
/** A mirror-node transaction approves (id, digest) only if it succeeded, the owner paid for it, and its memo is that exact approval. */
export function matchApproval(tx: MirrorTx, ownerId: string, id: string, digest: string): boolean {
  return tx.result === 'SUCCESS' && tx.transaction_id.split('-')[0] === ownerId
    && Buffer.from(tx.memo_base64 ?? '', 'base64').toString('utf8') === approvalMemo(id, digest);
}

export function request(decision: Bound): Approval {
  const id = randomUUID().slice(0, 8);
  const a: Approval = { id, createdAt: Date.now(), digest: digestOf(decision, id), decision, status: 'pending' };
  save([...load(), a]); return a;
}
export const get = (id: string) => load().find(a => a.id === id);
export const list = () => load();

/** HashPack signMessages signs the Hedera-prefixed message; accept the raw form too. */
export function verifySignature(pubKey: string, message: string, sigHex: string): boolean {
  const pk = PublicKey.fromString(pubKey), sig = Buffer.from(sigHex.replace(/^0x/, ''), 'hex');
  const raw = Buffer.from(message, 'utf8');
  const prefixed = Buffer.concat([Buffer.from('\x19Hedera Signed Message:\n' + raw.length), raw]);
  return pk.verify(prefixed, sig) || pk.verify(raw, sig);
}

export async function ownerPublicKey(accountId: string): Promise<string> {
  const r: any = await fetch(`${mirrorUrl()}/api/v1/accounts/${accountId}`).then(x => x.json());
  if (!r.key?.key) throw new Error('account has no single public key on the mirror node: ' + accountId);
  return r.key.key;
}

/** Only OWNER_ACCOUNT_ID may approve; its signature must cover the exact digest. */
export async function approve(id: string, signer: string, signatureHex: string, pubKey?: string): Promise<Approval> {
  const all = load(), a = all.find(x => x.id === id);
  if (!a) throw new Error('unknown approval ' + id);
  if (a.status !== 'pending') throw new Error('approval already ' + a.status);
  const owner = ownerAccount();
  if (!owner || signer !== owner) throw new Error('signer is not the owner account');
  const key = pubKey ?? await ownerPublicKey(owner);
  if (!verifySignature(key, approvalMessage(a.id, a.digest), signatureHex)) throw new Error('bad signature');
  Object.assign(a, { status: 'approved', signer, signatureHex, decidedAt: Date.now() }); save(all); return a;
}
/**
 * Reads the operator's recent CRYPTOTRANSFERs on the mirror node; a match marks the stored approval approved,
 * so the synchronous isApproved() inside the Agent Kit policy sees it.
 */
export async function approvedOnChain(id: string, decision: Bound): Promise<boolean> {
  const owner = ownerAccount();
  if (!owner) return false;
  const { operatorAccount, mirrorUrl } = await import('./account.js');
  const { accountId } = await operatorAccount();
  const r = await fetch(`${mirrorUrl()}/api/v1/transactions?account.id=${accountId}&transactiontype=CRYPTOTRANSFER&order=desc&limit=100`);
  if (!r.ok) throw new Error('mirror node ' + r.status);
  const digest = digestOf(decision, id);
  const hit = ((await r.json()) as { transactions?: MirrorTx[] }).transactions?.find(t => matchApproval(t, owner, id, digest));
  if (!hit) return false;
  const all = load(), a = all.find(x => x.id === id);
  if (a?.status === 'pending' && a.digest === digest) { Object.assign(a, { status: 'approved', signer: owner, txId: hit.transaction_id, decidedAt: Date.now() }); save(all); }
  return true;
}
/** Approved, not yet spent, and bound to this exact action in this weekend. */
export function isApproved(id: string | undefined, d: Bound): boolean {
  if (!id) return false;
  const a = get(id); return !!a && a.status === 'approved' && a.digest === digestOf(d, a.id);
}
/** One approval, one action: after the action is submitted the approval can never unlock another. */
export function consume(id: string) {
  const all = load(), a = all.find(x => x.id === id);
  if (a?.status === 'approved') { Object.assign(a, { status: 'consumed', consumedAt: Date.now() }); save(all); }
}
