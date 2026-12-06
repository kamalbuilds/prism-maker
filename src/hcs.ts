import { Client, TopicCreateTransaction, TopicMessageSubmitTransaction } from '@hiero-ledger/sdk';
import { withTimeout } from './timeouts.js';
import { hederaNet, hashscanUrl, mirrorUrl, operatorAccount, operatorKey, type HederaNet } from './account.js';

export type LogType = 'boot' | 'estimate' | 'news' | 'quote' | 'veto' | 'refusal' | 'widen' | 'pull' | 'restore' | 'fill' | 'approval';
/** One audit entry. Every field the decision used is in the message, so a reader needs nothing but the topic. */
export interface LogMsg { v: 1; t: LogType; marketId: string; ts: number; reason: string; data?: Record<string, unknown>; }

export const topicIdFor = (net: HederaNet = hederaNet()) => process.env[net === 'mainnet' ? 'HCS_TOPIC_ID' : 'HCS_TESTNET_TOPIC_ID']?.trim() || undefined;

export async function hederaClient(net: HederaNet = hederaNet()): Promise<Client> {
  const { accountId } = await operatorAccount(net);
  return (net === 'mainnet' ? Client.forMainnet() : Client.forTestnet()).setOperator(accountId, operatorKey(net));
}

/** Topic whose submit key is the operator key: only the agent can write to its audit trail. */
export async function createTopic(memo: string, net: HederaNet = hederaNet()): Promise<{ topicId: string; txId: string }> {
  const c = await hederaClient(net);
  try {
    const r = await new TopicCreateTransaction().setTopicMemo(memo).setSubmitKey(operatorKey(net).publicKey).execute(c);
    const rc = await r.getReceipt(c);
    return { topicId: rc.topicId!.toString(), txId: r.transactionId.toString() };
  } finally { c.close(); }
}

export interface Submitted { topicId: string; sequence: number; txId: string; consensusSec: number; }
let shared: Client | undefined;
export const log = (topicId: string, msg: Omit<LogMsg, 'v' | 'ts'> & { ts?: number }, net: HederaNet = hederaNet()): Promise<Submitted> =>
  withTimeout(submit(topicId, msg, net), 60_000, 'hcs submit').catch(e => { closeLog(); throw e; });
async function submit(topicId: string, msg: Omit<LogMsg, 'v' | 'ts'> & { ts?: number }, net: HederaNet): Promise<Submitted> {
  shared ??= await hederaClient(net);
  const full: LogMsg = { v: 1, ts: Math.floor(Date.now() / 1000), ...msg };
  const rs = await new TopicMessageSubmitTransaction().setTopicId(topicId).setMessage(JSON.stringify(full, (_, v) => (typeof v === 'bigint' ? v.toString() : v))).executeAll(shared);
  const rc = await rs[0].getReceipt(shared);
  const rec = await rs[rs.length - 1].getRecord(shared);
  return { topicId, sequence: Number(rc.topicSequenceNumber), txId: rs[0].transactionId.toString(), consensusSec: rec.consensusTimestamp.seconds.toNumber() };
}
export const closeLog = () => { shared?.close(); shared = undefined; };

export interface TopicMsg { sequence: number; consensusSec: number; msg: LogMsg; txId: string; payer?: string; consensusTs?: string; }
export const msgLink = (m: TopicMsg, net: HederaNet = hederaNet()) => `${hashscanUrl(net)}/transaction/${m.consensusTs ?? m.txId}`;
const txIdOf = (t: { account_id: string; transaction_valid_start: string }) => `${t.account_id}@${t.transaction_valid_start}`;

/** Every message on the topic, chunked messages reassembled; foreign or malformed messages are skipped. */
export async function readTopic(topicId: string, net: HederaNet = hederaNet(), order: 'asc' | 'desc' = 'asc', limit = 100): Promise<TopicMsg[]> {
  const out: TopicMsg[] = [], parts = new Map<string, any[]>();
  let url: string | null = `/api/v1/topics/${topicId}/messages?limit=${limit}&order=${order}`;
  while (url) {
    const res = await fetch(mirrorUrl(net) + url);
    if (res.status === 404) throw new Error(`topic ${topicId} not found on ${net} mirror`);
    if (!res.ok) throw new Error(`mirror ${res.status} reading ${topicId}`);
    const r: any = await res.json();
    for (const m of r.messages ?? []) {
      const ci = m.chunk_info; let group = [m];
      if (ci && ci.total > 1) {
        const k = txIdOf(ci.initial_transaction_id); group = [...(parts.get(k) ?? []), m]; parts.set(k, group);
        if (group.length < ci.total) continue;
        parts.delete(k); group.sort((a, b) => a.chunk_info.number - b.chunk_info.number);
      }
      const first = group[0], last = group[group.length - 1];
      try {
        const msg = JSON.parse(Buffer.concat(group.map(g => Buffer.from(g.message, 'base64'))).toString());
        if (msg?.v !== 1 || typeof msg.t !== 'string') continue;
        out.push({ sequence: first.sequence_number, consensusSec: Math.floor(Number(last.consensus_timestamp)), msg, txId: first.chunk_info?.initial_transaction_id ? txIdOf(first.chunk_info.initial_transaction_id) : '', payer: first.payer_account_id, consensusTs: first.consensus_timestamp });
      } catch { /* not ours */ }
    }
    url = order === 'desc' ? null : r.links?.next ?? null;
  }
  return out;
}
