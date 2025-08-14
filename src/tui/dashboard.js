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

  const theme = {
    fg: 'yellow',
    bg: 'black',
    grid: 'gray',
  };
  
  const grid = new contrib.grid({ rows: 12, cols: 12, screen });
  
	// Price + ATH (stacked thin text boxes) on the left side
	const priceText = grid.set(0, 0, 2, 8, blessed.box, {
		label: 'PRICE',
		style: { fg: theme.fg, border: { fg: theme.fg } },
	});
	const athText = grid.set(2, 0, 2, 8, blessed.box, {
		label: 'ATH',
		style: { fg: theme.fg, border: { fg: theme.fg } },
	});

	// Mempool percentage as a single-line bar rendered in content
	const mempoolBox = grid.set(4, 0, 2, 8, blessed.box, {
		label: 'MEMPOOL',
		tags: true,
		style: { fg: theme.fg, border: { fg: theme.fg } },
	});

	// Orderbook visualization (left stacked). Height trimmed to keep addresses larger.
	const orderBox = grid.set(6, 0, 3, 8, blessed.box, {
		label: 'ORDERBOOK (±1%)',
		tags: true,
		style: { fg: theme.fg, border: { fg: theme.fg } },
	});

	// Balances summary (single line)
	const balanceBox = grid.set(9, 0, 2, 8, blessed.box, {
		label: 'CUMULATIVE BALANCE',
		style: { fg: theme.fg, border: { fg: theme.fg } },
	});

	// Block height as a thin one-line box under the mempool gauge
	const heightText = grid.set(0, 8, 2, 4, blessed.box, {
		label: 'HEIGHT',
		style: { fg: theme.fg, border: { fg: theme.fg } },
	});

	// Log on the right side
	const log = grid.set(2, 8, 9, 4, contrib.log, {
		label: 'LOG',
		fg: 'white',
	});

  screen.key(['q', 'C-c'], () => process.exit(0));

	function renderOrderBookBar({ mid, bidDepth, askDepth }, exchanges, activeSet) {
		const total = (bidDepth || 0) + (askDepth || 0);
		if (total <= 0) return 'no data';
		const bidPct = bidDepth / total;
		const askPct = askDepth / total;
		
		// Use full container width for the bar
		const inner = Math.max(20, (orderBox.width || 60) - 4);
		
		// Calculate where the white separator should be positioned
		// Bids take up the left portion, asks take up the right portion
		const separatorPos = Math.round(bidPct * inner);
		
		// Create the full-width bar with bids (red) on left, asks (green) on right
		const bidBar = '█'.repeat(separatorPos);
		const askBar = '█'.repeat(inner - separatorPos);
		
		// exchanges line
		const exLine = exchanges.map(ex => {
			const active = activeSet.has(ex);
			return active
				? `{black-fg}{yellow-bg} ${ex} {/yellow-bg}{/black-fg}`
				: `{yellow-fg}${ex}{/yellow-fg}`;
		}).join('  ');
		
		// bar with proper colors: bids (red) on left, separator (white), asks (green) on right
		const coloredBidBar = `{red-fg}${bidBar}{/red-fg}`;
		const separator = `{white-fg}█{/white-fg}`;
		const coloredAskBar = `{green-fg}${askBar}{/green-fg}`;
		
		// dollar amounts line - bids first, then asks
		const dollarLine = `{white-fg}Bids: ${Math.round(bidDepth).toLocaleString()} | Asks: ${Math.round(askDepth).toLocaleString()}{/white-fg}`;
		
		return `${exLine}\n${coloredBidBar}${separator}${coloredAskBar}\n${dollarLine}`;
	}

  let athData = null;
  let lastAthFetch = 0;

  async function refresh() {
    try {
      const cfg = readConfig();
      const fiat = cfg.fiat || 'USD';
      const now = Date.now();
      const shouldRefreshAth = (!athData) || (now - lastAthFetch > 15 * 60 * 1000);
      const [priceInfo, heightInfo, memInfo] = await Promise.all([
        fetchPrice(fiat),
        fetchBlockHeight(),
        fetchMempoolVBytes(),
      ]);
      if (shouldRefreshAth) {
        try {
          athData = await fetchAthUSD();
          lastAthFetch = now;
        } catch {}
      }

      const sym = (fiat && fiat.toUpperCase() === 'USD') ? '$' : '';
      priceText.setContent(`${sym}${priceInfo.price.toLocaleString()} ${fiat}`);
      const ath = (athData && athData.ath) ? athData.ath : 0;
      const athDate = (athData && athData.date) ? athData.date : null;
      athText.setContent(`$${ath.toLocaleString()} USD${athDate ? `  (${athDate.toISOString().slice(0,10)})` : ''}`);

		// Mempool one-line bar
		const memPct = (memInfo.vbytes / 1_000_000) * 100;
		const inner = Math.max(10, (mempoolBox.width || 60) - 2);
		const fillLen = Math.min(inner, Math.round((Math.min(100, memPct) / 100) * inner));
		const bar = '█'.repeat(fillLen) + ' '.repeat(Math.max(0, inner - fillLen));
		const provider = memInfo.provider === 'umbrel-mempool' ? '[umbrel]' : `[${memInfo.provider}]`;
		mempoolBox.setLabel(`MEMPOOL  ${memPct.toFixed(1)}% of block ${provider}`);
		mempoolBox.setContent(bar);

		// Height text
		const heightProvider = heightInfo.provider === 'umbrel-mempool' ? '[umbrel]' : `[${heightInfo.provider}]`;
		heightText.setLabel(`HEIGHT ${heightProvider}`);
		heightText.setContent(`${heightInfo.height.toLocaleString()}`);

		const exchanges = ['kraken', 'coinbase', 'bitstamp', 'gemini'];
		const { combined, parts } = await aggregateDepth(exchanges);
		const sum = summarizeDepth(combined, 0.01);
		const activeSet = new Set(parts.map(p => (p.provider || p.exchange || '').toLowerCase()));
		orderBox.setContent(renderOrderBookBar(sum, exchanges, activeSet));

		// Cumulative balance
		const addrs = listAddresses();
		if (addrs.length) {
			const results = await Promise.all(addrs.map(a => fetchAddressSats(a, false)));
			const totalSats = results.reduce((s, r) => s + (r.sats || 0), 0);
			const btc = totalSats / 1e8;
			const provider = results[0]?.provider || 'unknown';
			balanceBox.setContent(`Total: ${btc.toFixed(8)} BTC (${totalSats.toLocaleString()} sats) [${provider}]`);
		} else {
			balanceBox.setContent('(no saved addresses)');
		}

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


