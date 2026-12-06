// Testnet stand-in for the owner's HashPack account, so the memo approval path runs end to end on Hedera testnet.
// On mainnet the owner approves from HashPack; this key never exists there.
//   tsx scripts/keys/owner-testnet.ts create            new ECDSA account funded with 5 HBAR by the testnet operator, saved to .env
//   tsx scripts/keys/owner-testnet.ts approve <id>      sends 1 tinybar to the agent with the memo of pending approval <id>
import 'dotenv/config';
import { appendFileSync, chmodSync } from 'node:fs';
import { AccountCreateTransaction, AccountId, Client, Hbar, PrivateKey, TransferTransaction } from '@hiero-ledger/sdk';
import { operatorAccount, operatorKey } from '../../src/account.js';

process.env.HEDERA_NETWORK = 'testnet';
const { get, approvalMemo } = await import('../../src/approvals.js');
const [cmd, arg] = process.argv.slice(2);
const op = await operatorAccount('testnet');

if (cmd === 'create') {
  if (process.env.OWNER_TESTNET_ACCOUNT_ID) throw new Error('OWNER_TESTNET_ACCOUNT_ID already set: ' + process.env.OWNER_TESTNET_ACCOUNT_ID);
  const client = Client.forTestnet().setOperator(AccountId.fromString(op.accountId), operatorKey('testnet'));
  const key = PrivateKey.generateECDSA();
  const rc = await (await new AccountCreateTransaction().setKeyWithoutAlias(key.publicKey).setInitialBalance(new Hbar(5)).execute(client)).getReceipt(client);
  const id = rc.accountId!.toString();
  appendFileSync('.env', `\nOWNER_TESTNET_PRIVATE_KEY=${key.toStringRaw()}\nOWNER_TESTNET_ACCOUNT_ID=${id}\n`);
  chmodSync('.env', 0o600);
  console.log(JSON.stringify({ ownerTestnetAccount: id, status: rc.status.toString(), hashscan: `https://hashscan.io/testnet/account/${id}` }));
  process.exit(0);
}
if (cmd === 'approve') {
  const a = arg && get(arg);
  if (!a) throw new Error('unknown approval id ' + arg);
  if (a.status !== 'pending') throw new Error('approval ' + arg + ' is ' + a.status);
  const id = process.env.OWNER_TESTNET_ACCOUNT_ID, raw = process.env.OWNER_TESTNET_PRIVATE_KEY;
  if (!id || !raw) throw new Error('run create first');
  const client = Client.forTestnet().setOperator(AccountId.fromString(id), PrivateKey.fromStringECDSA(raw));
  const memo = approvalMemo(a.id, a.digest);
  const resp = await new TransferTransaction().addHbarTransfer(id, Hbar.fromTinybars(-1)).addHbarTransfer(op.accountId, Hbar.fromTinybars(1)).setTransactionMemo(memo).execute(client);
  const rc = await resp.getReceipt(client);
  console.log(JSON.stringify({ approval: a.id, memo, status: rc.status.toString(), txId: resp.transactionId.toString() }));
  process.exit(0);
}
console.error('usage: owner-testnet.ts create | approve <approvalId>'); process.exit(2);
