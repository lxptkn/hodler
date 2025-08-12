import fs from 'fs';
import path from 'path';
import envPaths from 'env-paths';

const APP_NAME = 'btc-cli';

export const DEFAULT_CONFIG = {
  addresses: [],
  fiat: 'USD',
  alerts: {
    reorg: true,
    spending: true,
  },
  state: {
    lastSeen: {
      reorgHash: null,
      addressTx: {},
      addressSpendCount: {},
    },
  },
  providers: {
    pricePrimary: 'coingecko',
    priceFallback: 'coinbase',
    exchanges: ['kraken'],
    umbrel: {
      // Set these in your local config if you want to prefer your Umbrel node
      // e.g., "http://umbrel.local:4080/api" and "http://umbrel.local:3002"
      mempoolApiBase: null,
      esploraBase: null,
    },
  },
};

function getPaths() {
  const paths = envPaths(APP_NAME);
  const configDir = paths.config;
  const configFile = path.join(configDir, 'config.json');
  return { configDir, configFile };
}

export function getConfigFilePath() {
  return getPaths().configFile;
}

export function ensureConfig() {
  const { configDir, configFile } = getPaths();
  fs.mkdirSync(configDir, { recursive: true });
  if (!fs.existsSync(configFile)) {
    fs.writeFileSync(configFile, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf-8');
    return { ...DEFAULT_CONFIG };
  }
  return readConfig();
}

export function readConfig() {
  const { configFile } = getPaths();
  try {
    const text = fs.readFileSync(configFile, 'utf-8');
    const parsed = JSON.parse(text);
    return normalizeConfig(parsed);
  } catch (err) {
    // Corrupt or missing file: rewrite defaults
    fs.mkdirSync(path.dirname(configFile), { recursive: true });
    fs.writeFileSync(configFile, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf-8');
    return { ...DEFAULT_CONFIG };
  }
}

export function writeConfig(config) {
  const { configFile } = getPaths();
  const normalized = normalizeConfig(config);
  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify(normalized, null, 2), 'utf-8');
  return normalized;
}

export function updateConfig(patch) {
  const current = ensureConfig();
  const merged = deepMerge(current, patch);
  return writeConfig(merged);
}

export function getLastSeenSpendCount(address) {
  const cfg = ensureConfig();
  return cfg.state?.lastSeen?.addressSpendCount?.[address] ?? 0;
}

export function setLastSeenSpendCount(address, count) {
  const cfg = ensureConfig();
  if (!cfg.state) cfg.state = { lastSeen: { addressSpendCount: {} } };
  if (!cfg.state.lastSeen) cfg.state.lastSeen = { addressSpendCount: {} };
  if (!cfg.state.lastSeen.addressSpendCount) cfg.state.lastSeen.addressSpendCount = {};
  cfg.state.lastSeen.addressSpendCount[address] = Number(count) || 0;
  writeConfig(cfg);
  return cfg.state.lastSeen.addressSpendCount[address];
}

export function addAddress(address) {
  const cfg = ensureConfig();
  if (!cfg.addresses.includes(address)) {
    cfg.addresses.push(address);
    writeConfig(cfg);
  }
  return cfg.addresses.slice();
}

export function removeAddress(address) {
  const cfg = ensureConfig();
  const next = cfg.addresses.filter(a => a !== address);
  cfg.addresses = next;
  writeConfig(cfg);
  return next;
}

export function listAddresses() {
  const cfg = ensureConfig();
  return cfg.addresses.slice();
}

function normalizeConfig(input) {
  const cfg = { ...DEFAULT_CONFIG, ...input };
  cfg.addresses = Array.isArray(cfg.addresses) ? cfg.addresses : [];
  cfg.fiat = typeof cfg.fiat === 'string' ? cfg.fiat.toUpperCase() : 'USD';
  cfg.alerts = {
    ...DEFAULT_CONFIG.alerts,
    ...(input && input.alerts ? input.alerts : {}),
  };
  cfg.state = {
    ...DEFAULT_CONFIG.state,
    ...(input && input.state ? input.state : {}),
  };
  cfg.providers = {
    ...DEFAULT_CONFIG.providers,
    ...(input && input.providers ? input.providers : {}),
  };
  return cfg;
}

function deepMerge(base, patch) {
  if (Array.isArray(base) || Array.isArray(patch)) return patch;
  if (typeof base !== 'object' || base === null) return patch;
  if (typeof patch !== 'object' || patch === null) return patch;
  const out = { ...base };
  for (const key of Object.keys(patch)) {
    out[key] = deepMerge(base[key], patch[key]);
  }
  return out;
}


