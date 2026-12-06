import 'dotenv/config';
import { PrivateKey } from '@hiero-ledger/sdk';

export type HederaNet = 'mainnet' | 'testnet';
export const hederaNet = (): HederaNet => (process.env.HEDERA_NETWORK === 'mainnet' ? 'mainnet' : 'testnet');
export const mirrorUrl = (n: HederaNet = hederaNet()) => `https://${n}.mirrornode.hedera.com`;
export const hashscanUrl = (n: HederaNet = hederaNet()) => `https://hashscan.io/${n}`;

const KEY_VAR = { mainnet: 'HEDERA_EVM_PRIVATE_KEY', testnet: 'HEDERA_TESTNET_EVM_PRIVATE_KEY' } as const;
const ACCOUNT_VAR = { mainnet: 'HEDERA_ACCOUNT_ID', testnet: 'HEDERA_TESTNET_ACCOUNT_ID' } as const;

const hex = (n: HederaNet) => {
  const raw = process.env[KEY_VAR[n]]?.trim();
  if (!raw) throw new Error(`${KEY_VAR[n]} missing in .env`);
  return (raw.startsWith('0x') ? raw : '0x' + raw) as `0x${string}`;
};
/** ECDSA operator key for the network, read from .env only. */
export const operatorKey = (n: HederaNet = hederaNet()) => PrivateKey.fromStringECDSA(hex(n));
/** Same key as 0x hex, for EVM wallet providers. */
export const operatorKeyHex = (n: HederaNet = hederaNet()) => hex(n);

const cache = new Map<HederaNet, { accountId: string; evmAddress: string }>();
/** Account id from .env, else resolved from the key's EVM alias on the mirror node (alias accounts are auto-created on first funding). */
export async function operatorAccount(n: HederaNet = hederaNet()): Promise<{ accountId: string; evmAddress: string }> {
  const hit = cache.get(n);
  if (hit) return hit;
  const evmAddress = '0x' + operatorKey(n).publicKey.toEvmAddress();
  let accountId = process.env[ACCOUNT_VAR[n]]?.trim();
  if (!accountId) {
    const r = (await fetch(`${mirrorUrl(n)}/api/v1/accounts/${evmAddress}`).then((x) => x.json())) as { account?: string };
    if (!r.account) throw new Error(`no Hedera ${n} account for ${evmAddress} yet: send HBAR to that address to create it`);
    accountId = r.account;
  }
  const v = { accountId, evmAddress };
  cache.set(n, v);
  return v;
}
