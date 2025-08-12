import axios from 'axios';
import { requestJSON } from '../utils/http.js';
import { readConfig } from '../config.js';

const UA = 'btc-cli';

function getBases() {
  const cfg = readConfig();
  const umbrel = cfg?.providers?.umbrel || {};
  return {
    esploraBase: umbrel.esploraBase || null,
  };
}

// Return sats balance for a single address, optionally including mempool delta
export async function fetchAddressSats(address, includeMempool = false) {
  const { esploraBase } = getBases();
  const base = (esploraBase || 'https://mempool.space') + '/api';
  const url = `${base}/address/${address}`;
  const data = await requestJSON({ url, timeout: 12000, headers: { 'User-Agent': UA }, ttlMs: 2000 });
  const chain = data?.chain_stats ?? {};
  const mempool = data?.mempool_stats ?? {};
  const confirmed = (chain.funded_txo_sum ?? 0) - (chain.spent_txo_sum ?? 0);
  const pending = (mempool.funded_txo_sum ?? 0) - (mempool.spent_txo_sum ?? 0);
  const sats = includeMempool ? confirmed + pending : confirmed;
  return { address, sats, confirmedSats: confirmed, pendingSats: pending, provider: esploraBase ? 'umbrel-esplora' : 'mempool.space' };
}

export async function fetchAddressTxSummary(address) {
  const { esploraBase } = getBases();
  const base = (esploraBase || 'https://mempool.space') + '/api';
  const url = `${base}/address/${address}`;
  const data = await requestJSON({ url, timeout: 12000, headers: { 'User-Agent': UA }, ttlMs: 2000 });
  const chain = data?.chain_stats ?? {};
  const mempool = data?.mempool_stats ?? {};
  const spent = (chain.spent_txo_count ?? 0) + (mempool.spent_txo_count ?? 0);
  const funded = (chain.funded_txo_count ?? 0) + (mempool.funded_txo_count ?? 0);
  return { address, funded, spent, provider: esploraBase ? 'umbrel-esplora' : 'mempool.space' };
}


