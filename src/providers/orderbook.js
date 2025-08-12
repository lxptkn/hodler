import axios from 'axios';

const UA = 'btc-cli';

// Helpers
function toBook(bids, asks, provider) {
  return {
    bids: bids.filter(x => Number.isFinite(x.price) && Number.isFinite(x.volume)).sort((a, b) => b.price - a.price),
    asks: asks.filter(x => Number.isFinite(x.price) && Number.isFinite(x.volume)).sort((a, b) => a.price - b.price),
    provider,
  };
}

// Kraken XBTUSD depth
export async function fetchKrakenDepth(count = 25) {
  const { data } = await axios.get('https://api.kraken.com/0/public/Depth', {
    params: { pair: 'XBTUSD', count },
    timeout: 8000,
    headers: { 'User-Agent': UA },
  });
  const book = data?.result?.XXBTZUSD;
  if (!book) throw new Error('Kraken depth unavailable');
  const bids = (book.bids || []).map(([price, volume]) => ({ price: Number(price), volume: Number(volume) }));
  const asks = (book.asks || []).map(([price, volume]) => ({ price: Number(price), volume: Number(volume) }));
  return toBook(bids, asks, 'kraken');
}

// Coinbase Exchange BTC-USD depth (level 2)
export async function fetchCoinbaseDepth(count = 50) {
  const { data } = await axios.get('https://api.exchange.coinbase.com/products/BTC-USD/book', {
    params: { level: 2 },
    timeout: 8000,
    headers: {
      'User-Agent': UA,
      'CB-ACCESS-KEY': '',
    },
  });
  const bids = (data?.bids || []).slice(0, count).map(([price, size]) => ({ price: Number(price), volume: Number(size) }));
  const asks = (data?.asks || []).slice(0, count).map(([price, size]) => ({ price: Number(price), volume: Number(size) }));
  if (!bids.length || !asks.length) throw new Error('Coinbase depth unavailable');
  return toBook(bids, asks, 'coinbase');
}

// Bitstamp BTCUSD
export async function fetchBitstampDepth(count = 50) {
  const { data } = await axios.get('https://www.bitstamp.net/api/v2/order_book/btcusd/', {
    timeout: 8000,
    headers: { 'User-Agent': UA },
  });
  const bids = (data?.bids || []).slice(0, count).map(([price, amount]) => ({ price: Number(price), volume: Number(amount) }));
  const asks = (data?.asks || []).slice(0, count).map(([price, amount]) => ({ price: Number(price), volume: Number(amount) }));
  if (!bids.length || !asks.length) throw new Error('Bitstamp depth unavailable');
  return toBook(bids, asks, 'bitstamp');
}

// Gemini BTCUSD
export async function fetchGeminiDepth(count = 50) {
  const { data } = await axios.get('https://api.gemini.com/v1/book/btcusd', {
    timeout: 8000,
    headers: { 'User-Agent': UA },
    validateStatus: s => (s >= 200 && s < 300) || s === 429,
  });
  if (data && data.result === 'error') throw new Error('Gemini error');
  const bids = (data?.bids || []).slice(0, count).map(o => ({ price: Number(o.price), volume: Number(o.amount) }));
  const asks = (data?.asks || []).slice(0, count).map(o => ({ price: Number(o.price), volume: Number(o.amount) }));
  if (!bids.length || !asks.length) throw new Error('Gemini depth unavailable');
  return toBook(bids, asks, 'gemini');
}

export async function fetchDepthForExchange(exchange, count = 50) {
  const ex = String(exchange || '').toLowerCase();
  if (ex === 'kraken') return fetchKrakenDepth(count);
  if (ex === 'coinbase') return fetchCoinbaseDepth(count);
  if (ex === 'bitstamp') return fetchBitstampDepth(count);
  if (ex === 'gemini') return fetchGeminiDepth(count);
  throw new Error(`Unsupported exchange: ${exchange}`);
}

export async function aggregateDepth(exchanges = ['kraken'], count = 50) {
  const tasks = exchanges.map(ex => fetchDepthForExchange(ex, count)
    .then(book => ({ ok: true, ex, book }))
    .catch(err => ({ ok: false, ex, err: String(err?.message || err) })));
  const results = await Promise.all(tasks);
  const oks = results.filter(r => r.ok);
  if (!oks.length) throw new Error(`All exchanges failed: ${results.map(r => `${r.ex}:${r.err}`).join('; ')}`);
  const combined = {
    bids: oks.flatMap(r => r.book.bids),
    asks: oks.flatMap(r => r.book.asks),
  };
  combined.bids.sort((a, b) => b.price - a.price);
  combined.asks.sort((a, b) => a.price - b.price);
  return { combined, parts: oks.map(r => ({ exchange: r.ex, ...r.book })) };
}

export function summarizeDepth({ bids, asks }, pctBand = 0.01) {
  const bestBid = bids[0]?.price;
  const bestAsk = asks[0]?.price;
  const mid = (bestBid + bestAsk) / 2;
  const lower = mid * (1 - pctBand);
  const upper = mid * (1 + pctBand);
  const bidDepth = bids.filter(b => b.price >= lower).reduce((s, b) => s + b.price * b.volume, 0);
  const askDepth = asks.filter(a => a.price <= upper).reduce((s, a) => s + a.price * a.volume, 0);
  return { mid, bandPct: pctBand * 100, bidDepth, askDepth };
}


