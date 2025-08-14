import axios from 'axios';
import { requestJSON } from '../utils/http.js';

const UA = 'btc-cli';

export async function fetchAthUSD() {
  const data = await requestJSON({
    url: 'https://api.coingecko.com/api/v3/coins/bitcoin',
    params: {
      localization: false,
      tickers: false,
      market_data: true,
      community_data: false,
      developer_data: false,
      sparkline: false,
    },
    timeout: 8000,
    headers: { 'User-Agent': UA },
    ttlMs: 60_000,
  });
  const ath = data?.market_data?.ath?.usd;
  const athDate = data?.market_data?.ath_date?.usd;
  if (!ath) throw new Error('ATH unavailable');
  return { ath: Number(ath), date: athDate ? new Date(athDate) : null, provider: 'coingecko' };
}


