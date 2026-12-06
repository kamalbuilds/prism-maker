import 'dotenv/config';
import { createPublicClient, createWalletClient, http, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { hederaTestnet } from 'viem/chains';

export const RPC = process.env.HEDERA_TESTNET_RPC_URL || 'https://testnet.hashio.io/api';
export const MIRROR = 'https://testnet.mirrornode.hedera.com';
export const HASHSCAN = 'https://hashscan.io/testnet';
export const pub = createPublicClient({ chain: hederaTestnet, transport: http(RPC) });

/** The relay takes value in weibar (18 decimals) and hands contracts tinybar (8). */
export const tinybarToWei = (t: bigint) => t * 10n ** 10n;

export type Role = 'maker' | 'taker';
const KEY: Record<Role, string> = { maker: 'HEDERA_TESTNET_EVM_PRIVATE_KEY', taker: 'TAKER_TESTNET_EVM_PRIVATE_KEY' };
const ACCT: Record<Role, string> = { maker: 'HEDERA_TESTNET_ACCOUNT_ID', taker: 'TAKER_TESTNET_ACCOUNT_ID' };

/** maker: the agent's operator account. taker: the second account we control, used only to trade against the agent. */
export function signer(role: Role) {
  const raw = process.env[KEY[role]]?.trim();
  if (!raw) throw new Error(`${KEY[role]} missing in .env`);
  const account = privateKeyToAccount((raw.startsWith('0x') ? raw : '0x' + raw) as Hex);
  const wallet = createWalletClient({ chain: hederaTestnet, transport: http(RPC), account });
  return { role, account, wallet, accountId: process.env[ACCT[role]]!.trim() };
}

export async function receipt(hash: Hex) {
  const rc = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 });
  if (rc.status !== 'success') throw new Error('transaction reverted: ' + hash);
  return rc;
}
export const txLink = (hash: string) => `${HASHSCAN}/transaction/${hash}`;

/** HTS token balance of an account (tinybar-scale units) from the mirror node. */
export async function htsBalance(accountId: string, tokenAddr: string): Promise<bigint> {
  const id = '0.0.' + parseInt(tokenAddr.slice(2), 16);
  const r: any = await fetch(`${MIRROR}/api/v1/accounts/${accountId}/tokens?token.id=${id}`).then(x => x.json());
  return BigInt(r.tokens?.[0]?.balance ?? 0);
}
export async function hbarBalance(accountId: string): Promise<bigint> {
  const r: any = await fetch(`${MIRROR}/api/v1/accounts/${accountId}`).then(x => x.json());
  return BigInt(r.balance.balance);
}
