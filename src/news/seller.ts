import 'dotenv/config';
import express from 'express';
import { paymentMiddleware } from '@x402/express';
import { HTTPFacilitatorClient, x402ResourceServer } from '@x402/core/server';
import { ExactHederaScheme } from '@x402/hedera/exact/server';
import { gather } from './reduce.js';

/** Per request price in tinybar (0.05 HBAR). */
export const PRICE_TINYBAR = process.env.NEWS_PRICE_TINYBAR || '5000000';
export const FACILITATOR = process.env.X402_TESTNET_FACILITATOR_URL || 'https://x402.org/facilitator';

export function newsApp(payTo: string, route = '/news/hbar') {
  const rs = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR })).register('hedera:*', new ExactHederaScheme({}));
  const app = express();
  app.set('trust proxy', true); // behind the Vercel edge the request arrives as http; x-forwarded-proto carries the https the client used
  app.use(paymentMiddleware({
    [`GET ${route}`]: { accepts: [{ scheme: 'exact', price: { asset: '0.0.0', amount: PRICE_TINYBAR }, network: 'hedera:testnet', payTo }], description: 'HBAR and crypto-market headlines, last 48h, from CoinDesk, Cointelegraph, Decrypt and Google News', mimeType: 'application/json' },
  }, rs));
  app.get(route, async (req, res) => {
    const since = Number(req.query.since) || Math.floor(Date.now() / 1000) - 48 * 3600;
    res.json({ asset: 'HBAR', since, headlines: await gather(since) });
  });
  app.get(route + '/health', (_q, r) => { r.json({ ok: true, payTo, priceTinybar: PRICE_TINYBAR }); });
  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const payTo = process.env.NEWS_PAY_TO || process.env.OWNER_TESTNET_ACCOUNT_ID;
  if (!payTo) throw new Error('NEWS_PAY_TO or OWNER_TESTNET_ACCOUNT_ID missing');
  const port = Number(process.env.NEWS_PORT || 4021);
  newsApp(payTo).listen(port, () => console.log(`news desk on :${port}, paid in HBAR to ${payTo} via ${FACILITATOR}`));
}
