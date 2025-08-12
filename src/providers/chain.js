import axios from 'axios';
import { requestJSON } from '../utils/http.js';
import { readConfig } from '../config.js';

const UA = 'btc-cli';

function getUmbrelBases(cfg) {
  // Users will set these values in their local config (README instructs how)
  // e.g., cfg.providers.umbrel.mempoolApiBase, cfg.providers.umbrel.esploraBase
  const umbrel = cfg?.providers?.umbrel || {};
  return {
    mempoolApiBase: umbrel.mempoolApiBase || null,
    esploraBase: umbrel.esploraBase || null,
  };
}

export async function fetchBlockHeight() {
  const cfg = readConfig();
  const { mempoolApiBase } = getUmbrelBases(cfg);
  // Prefer Umbrel mempool API if available
  if (mempoolApiBase) {
    try {
      const { data } = await axios.get(`${mempoolApiBase.replace(/\/$/, '')}/blocks/tip/height`, {
        timeout: 7000,
        headers: { 'User-Agent': UA },
      });
      const height = Number(data);
      if (Number.isFinite(height)) return { height, provider: 'umbrel-mempool' };
    } catch {}
  }

  // Fallback to public mempool.space
  try {
    const data = await requestJSON({
      url: 'https://mempool.space/api/blocks/tip/height',
      timeout: 7000,
      headers: { 'User-Agent': UA },
      ttlMs: 5000,
    });
    const height = Number(data);
    if (Number.isFinite(height)) return { height, provider: 'mempool.space' };
  } catch {}

  throw new Error('Failed to fetch block height');
}

export async function fetchMempoolVBytes() {
  const cfg = readConfig();
  const { mempoolApiBase } = getUmbrelBases(cfg);
  // Prefer Umbrel mempool API
  if (mempoolApiBase) {
    try {
      const { data } = await axios.get(`${mempoolApiBase.replace(/\/$/, '')}/mempool`, {
        timeout: 7000,
        headers: { 'User-Agent': UA },
      });
      const vbytes = Number(data?.vbytes ?? data?.vsize);
      if (Number.isFinite(vbytes)) return { vbytes, provider: 'umbrel-mempool' };
    } catch {}
  }

  // Fallback to mempool.space
  try {
    const data = await requestJSON({
      url: 'https://mempool.space/api/mempool',
      timeout: 7000,
      headers: { 'User-Agent': UA },
      ttlMs: 5000,
    });
    const vbytes = Number(data?.vbytes ?? data?.vsize);
    if (Number.isFinite(vbytes)) return { vbytes, provider: 'mempool.space' };
  } catch {}

  throw new Error('Failed to fetch mempool data');
}

export async function fetchRecentBlocks(limit = 6) {
  const cfg = readConfig();
  const { mempoolApiBase } = getUmbrelBases(cfg);
  const path = `/blocks?limit=${encodeURIComponent(Math.max(1, limit))}`;
  // Prefer Umbrel
  if (mempoolApiBase) {
    try {
      const { data } = await axios.get(`${mempoolApiBase.replace(/\/$/, '')}${path}`, {
        timeout: 7000,
        headers: { 'User-Agent': UA },
      });
      if (Array.isArray(data)) {
        return {
          provider: 'umbrel-mempool',
          blocks: data.map(b => ({ height: b.height, hash: b.id, time: b.timestamp })),
        };
      }
    } catch {}
  }

  // Fallback public
  const data = await requestJSON({
    url: `https://mempool.space/api${path}`,
    timeout: 7000,
    headers: { 'User-Agent': UA },
    ttlMs: 5000,
  });
  if (!Array.isArray(data)) throw new Error('Failed to fetch recent blocks');
  return {
    provider: 'mempool.space',
    blocks: data.map(b => ({ height: b.height, hash: b.id, time: b.timestamp })),
  };
}


