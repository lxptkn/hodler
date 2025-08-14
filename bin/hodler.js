#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { ensureConfig, getConfigFilePath, readConfig, addAddress, removeAddress, listAddresses, updateConfig } from '../src/config.js';
import { validate as validateBtc } from 'bitcoin-address-validation';

function isValidBtcAddress(address) {
  try {
    const res = validateBtc(address);
    if (typeof res === 'boolean') return res;
    if (res && typeof res === 'object') return !!res.valid;
    return false;
  } catch {
    return false;
  }
}
import { fetchPrice } from '../src/providers/price.js';
import { fetchBlockHeight, fetchMempoolVBytes, fetchRecentBlocks } from '../src/providers/chain.js';
import { fetchAthUSD } from '../src/providers/ath.js';
import { fetchAddressSats, fetchAddressTxSummary } from '../src/providers/address.js';
import { getLastSeenSpendCount, setLastSeenSpendCount } from '../src/config.js';
import { aggregateDepth, fetchKrakenDepth, summarizeDepth } from '../src/providers/orderbook.js';
import { createDashboard } from '../src/tui/dashboard.js';

const program = new Command();

program
  .name('hodler')
  .description('Bitcoin CLI tool')
  .version('0.1.0');

program
  .command('hello')
  .description('Sanity check command')
  .action(() => {
    console.log(chalk.green('HODLER CLI is set up.'));
  });

program
  .command('config')
  .description('Show config file path and current config (read-only)')
  .action(() => {
    const cfg = ensureConfig();
    console.log(chalk.gray('Config file:'), getConfigFilePath());
    console.log(JSON.stringify(cfg, null, 2));
  });

program
  .command('height')
  .description('Show current block height and provider')
  .action(async () => {
    try {
      const { height, provider } = await fetchBlockHeight();
      console.log(`Height: ${height} (${provider})`);
    } catch (e) {
      console.error(chalk.red(e.message || 'Failed to fetch height'));
      process.exitCode = 1;
    }
  });

// Address book management
program
  .command('addr:add')
  .description('Add a Bitcoin address to the local address book')
  .argument('<address>')
  .action(addr => {
    const ok = isValidBtcAddress(addr);
    if (!ok) {
      console.error(chalk.red('Invalid Bitcoin address.'));
      process.exitCode = 1;
      return;
    }
    const after = addAddress(addr);
    console.log(`Added. Total addresses: ${after.length}`);
  });

program
  .command('addr:remove')
  .description('Remove a Bitcoin address from the local address book')
  .argument('<address>')
  .action(addr => {
    const after = removeAddress(addr);
    console.log(`Removed if present. Total addresses: ${after.length}`);
  });

program
  .command('addr:list')
  .description('List saved Bitcoin addresses')
  .action(() => {
    const addrs = listAddresses();
    if (!addrs.length) {
      console.log('No addresses saved.');
      return;
    }
    for (const a of addrs) console.log(a);
  });

program
  .command('mempool-pct')
  .description('Show mempool size as % of single block (1,000,000 vB default)')
  .option('-b, --block-vbytes <vbytes>', 'Block capacity in vbytes', '1000000')
  .action(async opts => {
    try {
      const { vbytes, provider } = await fetchMempoolVBytes();
      const capacity = Number(opts.blockVbytes || opts.blockVbytes === 0 ? opts.blockVbytes : opts.blockVbytes);
      const blockVBytes = Number.isFinite(capacity) ? capacity : 1000000;
      const pct = (vbytes / blockVBytes) * 100;
      console.log(`Mempool: ${vbytes.toLocaleString()} vB ≈ ${pct.toFixed(1)}% of ${blockVBytes.toLocaleString()} vB (${provider})`);
    } catch (e) {
      console.error(chalk.red(e.message || 'Failed to fetch mempool'));
      process.exitCode = 1;
    }
  });

program
  .command('reorg-watch')
  .description('Watch for chain reorgs ≥ 3 blocks deep')
  .option('-i, --interval <seconds>', 'Polling interval seconds', '30')
  .action(async opts => {
    const intervalMs = Math.max(5, Number(opts.interval) || 30) * 1000;
    console.log(chalk.gray(`Watching for reorgs (≥3 blocks). Poll every ${intervalMs / 1000}s. Ctrl+C to exit.`));
    let last = null;
    async function check() {
      try {
        const { blocks, provider } = await fetchRecentBlocks(6);
        const heads = blocks.slice(0, 4);
        const ids = heads.map(b => b.hash).join(',');
        if (last && last !== ids) {
          const depth3Changed = heads.length >= 4 && last.split(',')[3] !== heads[3].hash;
          if (depth3Changed) {
            console.log(chalk.red(`Reorg ≥3 detected via ${provider}. New tip: ${heads[0].hash} @ ${heads[0].height}`));
          }
        }
        last = ids;
      } catch (e) {
        console.error(chalk.red(e.message || 'Error checking blocks'));
      }
    }
    await check();
    setInterval(check, intervalMs);
  });

program
  .command('price')
  .description('Show current BTC price and provider')
  .option('-f, --fiat <code>', 'Fiat currency (e.g., USD, EUR, GBP)')
  .action(async opts => {
    try {
      const cfgFiat = (readConfig().fiat || 'USD');
      const desiredFiat = (opts.fiat || cfgFiat);
      const { price, provider, fiat } = await fetchPrice(desiredFiat);
      const sym = fiat && fiat.toUpperCase() === 'USD' ? '$' : '';
      console.log(`BTC/${fiat || 'USD'}: ${sym}${price.toLocaleString()} (${provider})`);
    } catch (e) {
      console.error(chalk.red(e.message || 'Failed to fetch price'));
      process.exitCode = 1;
    }
  });

program
  .command('ath')
  .description('Show Bitcoin all-time high (USD) and date')
  .action(async () => {
    try {
      const { ath, date, provider } = await fetchAthUSD();
      const dateStr = date ? date.toISOString().slice(0, 10) : 'unknown';
      console.log(`ATH: $${ath.toLocaleString()} on ${dateStr} (${provider})`);
    } catch (e) {
      console.error(chalk.red(e.message || 'Failed to fetch ATH'));
      process.exitCode = 1;
    }
  });

program
  .command('balance')
  .description('Show cumulative balance for provided or saved addresses and convert to fiat')
  .argument('[addresses...]')
  .option('--mempool', 'Include unconfirmed mempool deltas', false)
  .option('-f, --fiat <code>', 'Fiat currency (e.g., USD, EUR, GBP)')
  .action(async (addressesArg, opts) => {
    try {
      const addresses = (addressesArg && addressesArg.length ? addressesArg : listAddresses());
      if (!addresses.length) {
        console.log('No addresses provided or saved.');
        return;
      }
      const cfgFiat = (readConfig().fiat || 'USD');
      const desiredFiat = (opts.fiat || cfgFiat);
      const [priceInfo, results] = await Promise.all([
        fetchPrice(desiredFiat),
        Promise.all(addresses.map(a => fetchAddressSats(a, opts.mempool))),
      ]);
      const totalSats = results.reduce((s, r) => s + (r.sats || 0), 0);
      const provider = results[0]?.provider || 'unknown';
      const btc = totalSats / 1e8;
      const fiatTotal = btc * (priceInfo.price || 0);
      const fiatCode = priceInfo.fiat || 'USD';
      const sym = fiatCode === 'USD' ? '$' : '';
      console.log(`Total: ${btc.toFixed(8)} BTC (${totalSats.toLocaleString()} sats) [${provider}]`);
      console.log(`Value: ${sym}${fiatTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${fiatCode} (rate ${sym}${(priceInfo.price || 0).toLocaleString()})`);
    } catch (e) {
      console.error(chalk.red(e.message || 'Failed to fetch balances'));
      process.exitCode = 1;
    }
  });

program
  .command('balance:total')
  .description('Show only the cumulative total for provided or saved addresses')
  .argument('[addresses...]')
  .option('--mempool', 'Include unconfirmed mempool deltas', false)
  .option('-f, --fiat <code>', 'Fiat currency (e.g., USD, EUR, GBP)')
  .option('--json', 'Output JSON')
  .action(async (addressesArg, opts) => {
    try {
      const addresses = (addressesArg && addressesArg.length ? addressesArg : listAddresses());
      if (!addresses.length) {
        console.log('No addresses provided or saved.');
        return;
      }
      const cfgFiat = (readConfig().fiat || 'USD');
      const desiredFiat = (opts.fiat || cfgFiat);
      const [priceInfo, results] = await Promise.all([
        fetchPrice(desiredFiat),
        Promise.all(addresses.map(a => fetchAddressSats(a, opts.mempool))),
      ]);
      const totalSats = results.reduce((s, r) => s + (r.sats || 0), 0);
      const btc = totalSats / 1e8;
      const fiat = btc * (priceInfo.price || 0);
      if (opts.json) {
        console.log(JSON.stringify({
          addresses,
          includeMempool: !!opts.mempool,
          fiat: priceInfo.fiat || 'USD',
          rate: priceInfo.price || 0,
          total: { sats: totalSats, btc, fiat }
        }, null, 2));
        return;
      }
      const sym = (priceInfo.fiat || 'USD') === 'USD' ? '$' : '';
      console.log(`Total: ${btc.toFixed(8)} BTC (${totalSats.toLocaleString()} sats)`);
      console.log(`Value: ${sym}${fiat.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${priceInfo.fiat || 'USD'}`);
    } catch (e) {
      console.error(chalk.red(e.message || 'Failed to compute total'));
      process.exitCode = 1;
    }
  });

// Fiat preference management
program
  .command('fiat:set')
  .description('Set default fiat currency (e.g., USD, EUR, GBP)')
  .argument('<code>')
  .action(code => {
    const upper = String(code || '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(upper)) {
      console.error(chalk.red('Invalid fiat code. Use a 3-letter code like USD, EUR, GBP.'));
      process.exitCode = 1;
      return;
    }
    updateConfig({ fiat: upper });
    console.log(`Default fiat set to ${upper}.`);
  });

program
  .command('orderbook')
  .description('Show aggregated order book depth within ±band% around mid-price')
  .option('-p, --percent <pct>', 'Band percent around mid-price (e.g., 1 = ±1%)', '1')
  .option('-e, --exchanges <list>', 'Comma-separated exchanges (kraken,coinbase,bitstamp,gemini)', 'kraken')
  .action(async opts => {
    try {
      const raw = String(opts.exchanges || 'kraken');
      const list = raw.split(/[\s,]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
      const { combined, parts } = await aggregateDepth(list);
      const pct = Math.max(0.1, Number(opts.percent)) / 100;
      const { mid, bandPct, bidDepth, askDepth } = summarizeDepth(combined, pct);
      console.log(`Exchanges: ${parts.map(p => p.provider || p.exchange || 'unknown').join(', ')}`);
      console.log(`Mid: $${mid.toFixed(2)}  Band: ±${bandPct.toFixed(2)}%`);
      console.log(`Depth (aggregated): Bid $${Math.round(bidDepth).toLocaleString()}  Ask $${Math.round(askDepth).toLocaleString()}`);
    } catch (e) {
      console.error(chalk.red(e.message || 'Failed to fetch order book'));
      process.exitCode = 1;
    }
  });

program
  .command('dashboard')
  .description('Launch live terminal dashboard')
  .option('-r, --refresh <seconds>', 'Refresh interval', '10')
  .action(async opts => {
    const seconds = Math.max(3, Number(opts.refresh) || 10);
    await createDashboard({ refreshSeconds: seconds });
  });

program
  .command('spend-watch')
  .description('Watch saved addresses for new spending activity')
  .option('-i, --interval <seconds>', 'Polling interval seconds', '60')
  .action(async opts => {
    const addrs = listAddresses();
    if (!addrs.length) {
      console.log('No saved addresses to watch. Add some with `hodler addr:add <addr>`.');
      return;
    }
    const intervalMs = Math.max(10, Number(opts.interval) || 60) * 1000;
    console.log(chalk.gray(`Watching ${addrs.length} address(es) for spends. Poll every ${intervalMs / 1000}s. Ctrl+C to exit.`));
    async function check() {
      try {
        const summaries = await Promise.all(addrs.map(a => fetchAddressTxSummary(a)));
        for (const s of summaries) {
          const prev = getLastSeenSpendCount(s.address) || 0;
          if (s.spent > prev) {
            console.log(chalk.yellow(`Spend detected: ${s.address} (spent txos: ${prev} → ${s.spent}) [${s.provider}]`));
            setLastSeenSpendCount(s.address, s.spent);
          }
        }
      } catch (e) {
        console.error(chalk.red(e.message || 'Error checking address spends'));
      }
    }
    await check();
    setInterval(check, intervalMs);
  });

program.parseAsync(process.argv);
