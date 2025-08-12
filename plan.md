## Intended Features

- Current BTC price
- Current all-time high (ATH)
- Current cumulative value of provided addresses
- Ability to add and remove addresses
- Current block count (height)
- Chain reorg alerts (≥3 blocks)
- Mempool size as a percentage of a single block
- Order book depth
- Address spending alerts
- Fiat currency selection
- Config in OS-native directory

## Possible Features

### Market data
- ~~Price~~
- 24h/7d change, dominance, market cap
- ~~All-time high (ATH)~~
- ATH date and percent off ATH
- Fiat converter: sats ↔ BTC ↔ USD/EUR
- Terminal charts: sparkline or ASCII for last N days
- ~~Order book depth~~
- Depth bands and exchange coverage (e.g., ±1–2%, major exchanges)
- Bid/ask imbalance indicator
- Exchange net flows (inflows/outflows) as a sentiment proxy

### Chain and mining
- ~~Current block height~~
- Time since last block
- Halving countdown and estimated date
- Difficulty epoch progress and next adjustment estimate
- Hashrate trend and miner revenue estimates
- ~~Chain reorg alerts (≥3 blocks)~~
- Orphan rate
- Recent block cadence and variance (time since last block)
- Network snapshot: approximate node count, supply last active 1y+

### Fees and mempool
- Recommended fees (fast/30m/1h) and custom targets
- ~~Mempool size~~
- Unconfirmed transaction count
- Projected clearance time
- Consolidation timing heuristic

### Addresses and transactions
- ~~Balance (confirmed vs mempool)~~
- UTXO listing
- Address labels/tags
- Address validation and type detection (P2PKH/P2SH/Bech32)
- Transaction lookup: status, confirmations, fee rate, inputs/outputs
- Xpub watch (read-only): derive addresses and sum balances
- QR rendering for addresses/invoices in terminal
- UTXO count and largest UTXO per wallet/address
- Address reuse detection and change-address checks
- Dust detection and consolidation suggestions
- Privacy posture heuristics (basic clustering warnings, public tag exposure)
- Read-only xpub sanity checks (gap limit coverage, derivation path consistency)

### Watch and alerts
- Live watch mode for price, fees, or mempool
- Price thresholds and percent-move alerts (daily/weekly)
- Fee thresholds (notify when cheap to move)
- Mempool threshold (low congestion window)
- New incoming/outgoing transaction alerts for watched addresses
- ~~Reorg alerts (≥3 blocks)~~
- Difficulty change and halving countdown notifications

### Portfolio and DCA
- DCA calculator and break-even price
- PnL since purchases, USD cost basis, unrealized gain/loss
- Days-held per UTXO; highlight lots approaching 1-year mark
- FIFO/LIFO lot summaries (read-only estimates)
- ATH/ATL since purchase and current drawdown from ATH

### Lightning (optional)
- Decode invoices (BOLT11) and LNURL decode
- Public node info; local node metrics if configured
- Detect and report Lightning wallet balances (if accessible)

### UX, config, and operations
- JSON output across commands; 
- ~~fiat currency selection~~
- ~~Config in OS-native directory~~
- ~~Address watchlists (add/remove addresses)~~
- Labels
- Caching with TTL; offline fallback
- Plugin hooks to add commands later
- Periodic summaries (daily/weekly digest) for holders
- Export CSV summaries (balances, PnL, DCA log)



## Plan

1) Prerequisites (You) – DONE
    - Install Node.js LTS (>= 18) on your machine(s).
    - Ensure Git is installed and available in your shell.
    - Verify your network allows outbound HTTPS to public APIs.

2) Project setup (We) – DONE
    - Initialize the project with metadata, license, and repository.
    - Configure the CLI entry point and command name.
    - Add minimal linting/formatting and usage notes.

3) OS-native configuration (We) – DONE
    - Select the OS-native config directory for persistent settings.
    - Define a simple schema for stored data (addresses, fiat, alerts, preferences).
    - Implement first-run initialization and safe read/write helpers.

4) Providers and constraints (We) – DONE
   - Prefer Umbrel (LAN) where configured and reachable:
     - Chain height, recent blocks, mempool stats (Umbrel mempool backend or Electrs/Esplora HTTP).
     - Address balances via Umbrel Electrs/Esplora if exposed; otherwise public Esplora fallback.
   - Market data from external sources:
     - Price/ATH: CoinGecko primary; Coinbase fallback.
     - Order book depth: exchange APIs (default Kraken), configurable list.
   - Implement provider selection with timeouts and fallbacks; surface which provider is used.
   - No personal endpoints or addresses are committed; configuration is local-only.

5) Address book management (We) – DONE
   - Implement add/remove/list commands backed by the config store.
   - Validate addresses before saving; give clear confirmations.

6) Holdings and valuation (We) – DONE
    - Fetch balances for saved addresses (confirmed; optionally include unconfirmed).
    - Fetch current price and compute cumulative fiat value.
    - Present totals and per-address breakdown.

7) Current price (We) – DONE
    - Implement a command to display current BTC price with fallback and timeouts.

8) Current ATH (We) – DONE
    - Implement a command to display ATH value and date.

9) Block height (We) – DONE
    - Implement a command to fetch and show current block count.

10) Chain reorg alerts (We) – DONE
    - Implement a watch that periodically checks recent blocks for ≥3-block reorgs.
    - Persist minimal state to avoid duplicate alerts. (Optional)

11) Mempool percentage of a block (We) – DONE
    - Retrieve mempool size and compute percentage relative to single-block capacity.
    - Expose via a dedicated command.

12) Order book depth (We) – DONE
    - Query selected exchanges and aggregate cumulative bid/ask depth around mid-price.
    - Output a concise depth summary.

13) Address spending alerts (We) – DONE
    - Monitor saved addresses for spends; include mempool and confirmed events where possible.
    - Store last-seen transactions to deduplicate notifications.
    - Provide enable/disable toggles in config.

14) Fiat selection (We + You) – DONE
    - Implement a fiat preference in config and honor it across outputs.
    - (You) Set your preferred fiat in the tool once implemented.

15) Cross-platform checks (We + You)
    - Verify execution on Windows, macOS, and Linux terminals.
    - Ensure executable permissions and line endings are correct on Unix.

16) Reliability and limits (We) – DONE
    - Add request timeouts, retries with backoff, and simple caching.
    - Provide clear error messages and fallbacks when providers fail.

17) Local install and run (You) – DONE
    - Install/link the CLI locally and run each command end-to-end.
    - Report any environment-specific issues.

18) Terminal dashboard (We – later)
    - Add a full-screen TUI dashboard with live panels (price/ATH, height, mempool %, fees, order book, balances) and simple charts.
    - Prefer `neo-blessed` + `blessed-contrib` (or similar) with 5–15s refresh cadence and caching.
