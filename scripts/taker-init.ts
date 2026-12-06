import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { appendFileSync, readFileSync } from 'node:fs';
import { AccountId, Hbar, TransferTransaction } from '@hiero-ledger/sdk';
import { hederaClient } from '../src/hcs.js';
import { operatorAccount } from '../src/account.js';
import { MIRROR } from '../src/venue/chain.js';
process.env.HEDERA_NETWORK = 'testnet';
const envp = new URL('../.env', import.meta.url).pathname;
const env = readFileSync(envp, 'utf8');
let key = env.match(/^TAKER_TESTNET_EVM_PRIVATE_KEY=(.+)$/m)?.[1];
if (!key) { key = generatePrivateKey(); appendFileSync(envp, '\nTAKER_TESTNET_EVM_PRIVATE_KEY=' + key + '\n'); }
const addr = privateKeyToAccount(key as `0x${string}`).address;
const amt = Number(process.argv[2] ?? 15);
const c = await hederaClient('testnet'); const { accountId } = await operatorAccount('testnet');
const r = await new TransferTransaction().addHbarTransfer(accountId, new Hbar(-amt)).addHbarTransfer(AccountId.fromEvmAddress(0, 0, addr), new Hbar(amt)).execute(c);
await r.getReceipt(c); c.close();
let id = '';
for (let i = 0; i < 20 && !id; i++) { const j: any = await fetch(`${MIRROR}/api/v1/accounts/${addr}`).then(x => x.json()); id = j.account ?? ''; if (!id) await new Promise(r => setTimeout(r, 3000)); }
if (!id) throw new Error('taker account not created');
if (!/^TAKER_TESTNET_ACCOUNT_ID=/m.test(env)) appendFileSync(envp, 'TAKER_TESTNET_ACCOUNT_ID=' + id + '\n');
console.log('taker account', id, addr, 'funding tx', r.transactionId.toString());
