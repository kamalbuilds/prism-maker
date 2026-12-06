# The x402 news desk

Source: CoinDesk, Cointelegraph, Decrypt and Google News RSS, filtered to HBAR and crypto-market headlines, sold at https://prism-maker.vercel.app/api/news for 0.05 HBAR per request on `hedera:testnet` through the x402.org facilitator.

Unpaid request, 402 with the payment requirement:

```bash
curl -i https://prism-maker.vercel.app/api/news
# HTTP/2 402
# payment-required: base64 JSON, scheme exact, network hedera:testnet, asset 0.0.0 (HBAR), amount 5000000 tinybar, payTo 0.0.11757504
```

Paid so far: 13 purchases, 0.65 HBAR, each logged to HCS with its payment transaction.

Latest purchase that carries the before and after estimate, HCS entry [64](https://hashscan.io/testnet/transaction/1796555811.348751104) at 2026-12-06T11:16:52Z:

| field | value |
|---|---|
| Lead headline | What's behind Hedera's latest 7.9% price surge? - Traders Union (news.google.com, 2.5h old) |
| Tilt / event risk | 0.11 / 0.22 |
| p before, after | 0.539, 0.539 (+0) |
| sigma before, after | 0.142, 0.141 |
| Payment | [transaction](https://hashscan.io/testnet/transaction/1796555804.989376104) |
