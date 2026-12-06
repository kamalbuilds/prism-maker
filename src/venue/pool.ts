import { parseAbi, type Address } from 'viem';
import { pub, receipt, signer, tinybarToWei, type Role } from './chain.js';
import { tokenAbi } from './predera.js';

/** SaucerSwap V1 on Hedera testnet. */
export const ROUTER: Address = '0x0000000000000000000000000000000000004b40';
export const FACTORY: Address = '0x00000000000000000000000000000000000026e7';
export const EXCHANGE_RATE: Address = '0x0000000000000000000000000000000000000168';

const router = parseAbi([
  'function getAmountsOut(uint256,address[]) view returns (uint256[])',
  'function addLiquidityNewPool(address,address,uint256,uint256,uint256,uint256,address,uint256) payable returns (uint256,uint256,uint256)',
  'function addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256) returns (uint256,uint256,uint256)',
  'function removeLiquidity(address,address,uint256,uint256,uint256,address,uint256) returns (uint256,uint256)',
  'function swapExactTokensForTokens(uint256,uint256,address[],address,uint256) returns (uint256[])',
]);
const factory = parseAbi(['function pairCreateFee() view returns (uint256)', 'function getPair(address,address) view returns (address)']);
const rate = parseAbi(['function tinycentsToTinybars(uint256) view returns (uint256)']);
const pair = parseAbi(['function getReserves() view returns (uint112,uint112,uint32)', 'function token0() view returns (address)', 'function lpToken() view returns (address)']);
const erc20 = parseAbi(['function allowance(address,address) view returns (uint256)', 'function totalSupply() view returns (uint256)', 'function balanceOf(address) view returns (uint256)', 'function approve(address,uint256) returns (bool)']);
const lpOf = (p: Address) => pub.readContract({ address: p, abi: pair, functionName: 'lpToken' });

const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 600);

export async function pairAddress(a: Address, b: Address): Promise<Address | null> {
  const p = await pub.readContract({ address: FACTORY, abi: factory, functionName: 'getPair', args: [a, b] });
  return /^0x0+$/.test(p) ? null : p;
}

/** Reserves ordered as (reserveA, reserveB) for the given token order. */
export async function reserves(a: Address, b: Address): Promise<{ ra: bigint; rb: bigint; pair: Address } | null> {
  const p = await pairAddress(a, b); if (!p) return null;
  const [r0, r1] = await pub.readContract({ address: p, abi: pair, functionName: 'getReserves' });
  const t0 = await pub.readContract({ address: p, abi: pair, functionName: 'token0' });
  const aIs0 = t0.toLowerCase() === a.toLowerCase();
  return { ra: aIs0 ? r0 : r1, rb: aIs0 ? r1 : r0, pair: p };
}

const MAX_ALLOWANCE = 2n ** 63n - 1n;
/** HTS approvals cost about 0.73M gas each, so the router gets one maximal allowance per token and the call is skipped while it covers the amount. */
const approve = async (token: Address, amount: bigint, role: Role) => {
  const s = signer(role);
  const have = await pub.readContract({ address: token, abi: erc20, functionName: 'allowance', args: [s.account.address, ROUTER] }).catch(() => 0n);
  if (have >= amount) return;
  await receipt(await s.wallet.writeContract({ address: token, abi: tokenAbi, functionName: 'approve', args: [ROUTER, MAX_ALLOWANCE], gas: 1_000_000n }));
};

/** Opens the pool. The USD-denominated creation fee is converted to tinybar through the exchange-rate system contract. */
export async function openPool(a: Address, b: Address, amtA: bigint, amtB: bigint, role: Role = 'maker') {
  const s = signer(role);
  const fee = await pub.readContract({ address: EXCHANGE_RATE, abi: rate, functionName: 'tinycentsToTinybars', args: [await pub.readContract({ address: FACTORY, abi: factory, functionName: 'pairCreateFee' })] });
  await approve(a, amtA, role); await approve(b, amtB, role);
  const value = tinybarToWei(fee * 103n / 100n);
  const hash = await s.wallet.writeContract({ address: ROUTER, abi: router, functionName: 'addLiquidityNewPool', args: [a, b, amtA, amtB, 0n, 0n, s.account.address, deadline()], value, gas: 8_000_000n });
  await receipt(hash); return { hash, feeTinybar: fee };
}

export async function addLiquidity(a: Address, b: Address, amtA: bigint, amtB: bigint, role: Role = 'maker') {
  const s = signer(role); await approve(a, amtA, role); await approve(b, amtB, role);
  const hash = await s.wallet.writeContract({ address: ROUTER, abi: router, functionName: 'addLiquidity', args: [a, b, amtA, amtB, 0n, 0n, s.account.address, deadline()], gas: 1_500_000n });
  await receipt(hash); return hash;
}

/** Pulls a fraction (basis points) of the maker's liquidity. This is how the agent pulls its quotes. */
export async function pullLiquidity(a: Address, b: Address, bps: number, role: Role = 'maker') {
  const s = signer(role); const p = await pairAddress(a, b); if (!p) throw new Error('no pool');
  const lpt = await lpOf(p), lp = await pub.readContract({ address: lpt, abi: erc20, functionName: 'balanceOf', args: [s.account.address] });
  const amt = lp * BigInt(bps) / 10000n; if (amt === 0n) throw new Error('no liquidity to pull');
  await approve(lpt, amt, 'maker');
  const hash = await s.wallet.writeContract({ address: ROUTER, abi: router, functionName: 'removeLiquidity', args: [a, b, amt, 0n, 0n, s.account.address, deadline()], gas: 1_500_000n });
  await receipt(hash); return hash;
}

export async function lpShare(a: Address, b: Address, holder: Address): Promise<number> {
  const p = await pairAddress(a, b); if (!p) return 0;
  const lp = await lpOf(p);
  const [bal, sup] = await Promise.all([pub.readContract({ address: lp, abi: erc20, functionName: 'balanceOf', args: [holder] }), pub.readContract({ address: lp, abi: erc20, functionName: 'totalSupply' })]);
  return sup === 0n ? 0 : Number(bal) / Number(sup);
}

export async function quoteOut(amountIn: bigint, from: Address, to: Address): Promise<bigint> {
  const r = await pub.readContract({ address: ROUTER, abi: router, functionName: 'getAmountsOut', args: [amountIn, [from, to]] });
  return r[1];
}

/** Exact-in swap with a slippage floor in basis points off the router quote. */
export async function swap(from: Address, to: Address, amountIn: bigint, slippageBps: number, role: Role) {
  const s = signer(role); const out = await quoteOut(amountIn, from, to); const min = out * BigInt(10000 - slippageBps) / 10000n;
  await approve(from, amountIn, role);
  const hash = await s.wallet.writeContract({ address: ROUTER, abi: router, functionName: 'swapExactTokensForTokens', args: [amountIn, min, [from, to], s.account.address, deadline()], gas: 1_500_000n });
  await receipt(hash); return { hash, quotedOut: out };
}
