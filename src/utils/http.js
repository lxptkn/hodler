import axios from 'axios';

const cache = new Map();

function buildKey(url, params) {
  const sortedParams = params
    ? Object.fromEntries(Object.entries(params).sort(([a], [b]) => (a > b ? 1 : -1)))
    : undefined;
  return JSON.stringify({ url, params: sortedParams });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function requestJSON({ url, params, timeout = 8000, headers = {}, ttlMs = 0, validateStatus }) {
  const key = ttlMs > 0 ? buildKey(url, params) : null;
  const now = Date.now();
  if (key && cache.has(key)) {
    const entry = cache.get(key);
    if (entry.expiresAt > now) {
      return entry.data;
    }
    cache.delete(key);
  }

  const attempts = [0, 500, 1000];
  let lastErr;
  for (let i = 0; i < attempts.length; i += 1) {
    if (i > 0) await sleep(attempts[i]);
    try {
      const res = await axios.get(url, {
        params,
        timeout,
        headers,
        validateStatus,
      });
      const data = res.data;
      if (key && ttlMs > 0) {
        cache.set(key, { data, expiresAt: now + ttlMs });
      }
      return data;
    } catch (err) {
      lastErr = err;
      // retry on network errors or 5xx
      const status = err?.response?.status;
      if (status && status < 500 && status !== 429) break;
    }
  }
  throw lastErr || new Error('Request failed');
}


