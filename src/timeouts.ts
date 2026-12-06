/** A promise that outlives its budget is a hung loop: every await on the network is bounded here or by an AbortSignal. */
export class TimeoutError extends Error { constructor(label: string, ms: number) { super(`${label} exceeded ${ms}ms`); this.name = 'TimeoutError'; } }

export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const dead = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new TimeoutError(label, ms)), ms); });
  return Promise.race([p, dead]).finally(() => clearTimeout(t));
}

/** Every fetch without its own signal gets one: the x402 paid call, mirror node, Prism gRPC-web and the other unbounded reads. */
export function installFetchTimeout(ms = Number(process.env.FETCH_TIMEOUT_MS) || 30_000) {
  const orig = globalThis.fetch;
  globalThis.fetch = ((input: any, init?: any) => orig(input, init?.signal || input instanceof Request ? init : { ...init, signal: AbortSignal.timeout(ms) })) as typeof fetch;
}

export const cycleBudgetMs = () => (Number(process.env.AGENT_CYCLE_TIMEOUT_SEC) || 360) * 1000;
