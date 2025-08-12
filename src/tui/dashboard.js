import blessed from 'blessed';
import contrib from 'blessed-contrib';
import chalk from 'chalk';
import { readConfig } from '../config.js';
import { fetchPrice } from '../providers/price.js';
import { fetchAthUSD } from '../providers/ath.js';
import { fetchBlockHeight, fetchMempoolVBytes } from '../providers/chain.js';
import { aggregateDepth, summarizeDepth } from '../providers/orderbook.js';
import { listAddresses } from '../config.js';
import { fetchAddressSats } from '../providers/address.js';

export async function createDashboard({ refreshSeconds = 10 } = {}) {
  const screen = blessed.screen({
    smartCSR: true,
    dockBorders: true,
    fullUnicode: true,
    title: 'BTC Dashboard',
  });

  const grid = new contrib.grid({ rows: 12, cols: 12, screen });

  const theme = {
    fg: '#f97316', // orange
    bg: '#000000',
    grid: '#333333',
  };

  // Price box
  const priceBox = grid.set(0, 0, 3, 4, contrib.gauge, {
    label: 'PRICE / OFF ATH',
    stroke: theme.fg,
    fill: theme.bg,
  });

  // Height + mempool
  const chainBox = grid.set(0, 4, 3, 4, contrib.table, {
    label: 'CHAIN',
    keys: true,
    interactive: false,
    columnWidth: [16, 22],
    style: { fg: theme.fg, border: { fg: theme.fg }, header: { fg: theme.fg } },
  });

  // Orderbook summary
  const orderBox = grid.set(0, 8, 3, 4, contrib.table, {
    label: 'ORDERBOOK (±1%)',
    columnWidth: [18, 18],
    style: { fg: theme.fg, border: { fg: theme.fg }, header: { fg: theme.fg } },
  });

  // Balances
  const balanceBox = grid.set(3, 0, 4, 6, contrib.table, {
    label: 'BALANCES (SAVED ADDRESSES)',
    columnWidth: [44, 20, 20],
    style: { fg: theme.fg, border: { fg: theme.fg }, header: { fg: theme.fg } },
  });

  // Sparklines for price and mempool
  const sparkBox = grid.set(3, 6, 4, 6, contrib.sparkline, {
    label: 'PRICE / MEMPOOL SPARK',
    style: { fg: theme.fg, border: { fg: theme.fg } },
  });

  // Log
  const log = grid.set(7, 0, 5, 12, contrib.log, {
    label: 'LOG',
    fg: theme.fg,
  });

  screen.key(['q', 'C-c'], () => process.exit(0));

  const priceHistory = [];
  const memHistory = [];

  async function refresh() {
    try {
      const cfg = readConfig();
      const fiat = cfg.fiat || 'USD';
      const [priceInfo, athInfo, heightInfo, memInfo] = await Promise.all([
        fetchPrice(fiat),
        fetchAthUSD(),
        fetchBlockHeight(),
        fetchMempoolVBytes(),
      ]);

      const offAthPct = athInfo.ath > 0 ? ((athInfo.ath - priceInfo.price) / athInfo.ath) * 100 : 0;
      const gauge = Math.max(0, Math.min(100, 100 - offAthPct));
      priceBox.setData([gauge]);
      priceBox.setLabel(`PRICE / OFF ATH  ${fiat}   ${priceInfo.price.toLocaleString()}  (${offAthPct.toFixed(2)}% off)`);

      chainBox.setData({ headers: ['Metric', 'Value'], data: [
        ['Height', `${heightInfo.height.toLocaleString()} (${heightInfo.provider})`],
        ['Mempool %', (() => {
          const pct = (memInfo.vbytes / 1_000_000) * 100;
          return `${pct.toFixed(1)}% (${memInfo.provider})`;
        })()],
      ]});

      const { combined, parts } = await aggregateDepth(['kraken', 'coinbase', 'bitstamp', 'gemini']);
      const sum = summarizeDepth(combined, 0.01);
      orderBox.setData({ headers: ['Metric', 'Value'], data: [
        ['Mid', `$${sum.mid.toFixed(2)}`],
        ['Bid depth', `$${Math.round(sum.bidDepth).toLocaleString()}`],
        ['Ask depth', `$${Math.round(sum.askDepth).toLocaleString()}`],
        ['Exchanges', parts.map(p => p.provider || p.exchange).join(', ')],
      ]});

      const addrs = listAddresses();
      if (addrs.length) {
        const results = await Promise.all(addrs.map(a => fetchAddressSats(a, false)));
        const rows = results.map(r => [r.address, (r.sats / 1e8).toFixed(8) + ' BTC', r.sats.toLocaleString() + ' sats']);
        balanceBox.setData({ headers: ['Address', 'BTC', 'Sats'], data: rows });
      } else {
        balanceBox.setData({ headers: ['Address', 'BTC', 'Sats'], data: [['(no saved addresses)', '', '']] });
      }

      // push spark data
      priceHistory.push(priceInfo.price);
      if (priceHistory.length > 30) priceHistory.shift();
      const memPct = (memInfo.vbytes / 1_000_000) * 100;
      memHistory.push(memPct);
      if (memHistory.length > 30) memHistory.shift();
      sparkBox.setData(['price', 'mempool%'], [priceHistory, memHistory]);

      log.log(chalk.gray(`[${new Date().toLocaleTimeString()}] refresh ok`));
      screen.render();
    } catch (e) {
      log.log(chalk.red(e.message || 'refresh error'));
      screen.render();
    }
  }

  await refresh();
  const interval = setInterval(refresh, refreshSeconds * 1000);
  screen.on('destroy', () => clearInterval(interval));
}


