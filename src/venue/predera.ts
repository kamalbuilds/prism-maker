import { parseAbi, stringToHex, type Address, type Hex } from 'viem';
import { pub, receipt, signer, tinybarToWei, type Role } from './chain.js';

/** Predera PredictionMarkets (MIT, github.com/superhbar/prediction-market), live on Hedera testnet. */
export const PREDERA: Address = (process.env.PREDERA_ADDRESS as Address) || '0x2528B83f1B73780a226838039376cc1435b5F289';

export const abi = parseAbi([
  'function createMarket(bytes32 feedKey, int256 strike, uint64 expiry) payable returns (uint256)',
  'function stake(uint256 marketId, bool yes) payable',
  'function marketCount() view returns (uint256)',
  'function minDuration() view returns (uint64)',
  'function maxDuration() view returns (uint64)',
  'function getMarket(uint256) view returns ((bytes32 feedKey,int256 strike,uint64 expiry,address creator,address yesToken,address noToken,uint256 yesPool,uint256 noPool,uint256 reserve,uint8 state,uint8 outcome,uint8 source,int256 settlementPrice,uint64 settlementTime,uint8 retriesLeft,address schedule,bool schedulePending))',
  'event MarketCreated(uint256 indexed marketId, bytes32 feedKey, int256 strike, uint64 expiry, address creator, address yesToken, address noToken, address schedule, uint256 reserve)',
]);
const erc20 = parseAbi(['function associate()', 'function approve(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)']);

export interface MarketInfo { id: bigint; feedKey: string; strike: number; expiry: number; yesToken: Address; noToken: Address; yesPool: bigint; noPool: bigint; state: number; outcome: number; }

export async function getMarket(id: bigint): Promise<MarketInfo> {
  const m = await pub.readContract({ address: PREDERA, abi, functionName: 'getMarket', args: [id] });
  return { id, feedKey: Buffer.from(m.feedKey.slice(2), 'hex').toString().replace(/\0+$/, ''), strike: Number(m.strike) / 1e18, expiry: Number(m.expiry), yesToken: m.yesToken, noToken: m.noToken, yesPool: m.yesPool, noPool: m.noPool, state: m.state, outcome: m.outcome };
}

/** Creates a market. value covers two HTS token creations plus the settlement reserve. */
export async function createMarket(feed: string, strike: number, expiry: number, valueTinybar: bigint, role: Role = 'maker') {
  const s = signer(role);
  const hash = await s.wallet.writeContract({ address: PREDERA, abi, functionName: 'createMarket', args: [stringToHex(feed, { size: 32 }), BigInt(Math.round(strike * 1e18)), BigInt(expiry)], value: tinybarToWei(valueTinybar), gas: 3_000_000n });
  const rc = await receipt(hash);
  const id = await pub.readContract({ address: PREDERA, abi, functionName: 'marketCount' }).then(c => c - 1n);
  return { hash, id, rc };
}

/** HIP-719 association so the account can hold a position token. Idempotent: already-associated accounts revert, which is treated as done. */
export async function associate(token: Address, role: Role) {
  const s = signer(role);
  try { const h = await s.wallet.writeContract({ address: token, abi: erc20, functionName: 'associate', gas: 1_000_000n }); await receipt(h); return h; } catch (e) { if (/already|TOKEN_ALREADY_ASSOCIATED|revert/i.test(String(e))) return null; throw e; }
}

export async function stake(id: bigint, yes: boolean, tinybar: bigint, role: Role) {
  const s = signer(role);
  const hash = await s.wallet.writeContract({ address: PREDERA, abi, functionName: 'stake', args: [id, yes], value: tinybarToWei(tinybar), gas: 1_500_000n });
  await receipt(hash); return hash;
}
export const tokenAbi = erc20;
export type { Hex };
