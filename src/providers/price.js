import { requestJSON } from '../utils/http.js';

const UA = 'btc-cli';

export async function fetchPrice(fiat = 'USD') {
  const vs = String(fiat || 'USD').toLowerCase();
  const cur = String(fiat || 'USD').toUpperCase();
  // Try CoinGecko → fallback Coinbase
  try {
    const data = await requestJSON({
      url: 'https://api.coingecko.com/api/v3/simple/price',
      params: { ids: 'bitcoin', vs_currencies: vs },
      timeout: 8000,
      headers: { 'User-Agent': UA },
      ttlMs: 10000,
    });
    const p = data?.bitcoin?.[vs];
    if (p && Number(p) > 0) return { price: Number(p), provider: 'coingecko', fiat: cur };
  } catch {}

  try {
    const data = await requestJSON({
      url: 'https://api.coinbase.com/v2/prices/spot',
      params: { currency: cur },
      timeout: 8000,
      headers: { 'User-Agent': UA },
      ttlMs: 10000,
    });
    const p = Number(data?.data?.amount);
    if (p && p > 0) return { price: p, provider: 'coinbase', fiat: cur };
  } catch {}

  throw new Error('Failed to fetch BTC price from providers');
}


