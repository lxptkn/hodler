## Bitcoin CLI – Product Requirements Document (PRD)

### 1. Overview
- A cross‑platform command‑line tool for Bitcoin holders to view current market data, monitor wallet holdings, and receive key network signals.
- Primary focus: quick, reliable answers in terminal with optional JSON for scripting.

### 2. Goals
- Deliver fast access to current BTC price and ATH.
- Show cumulative value of user‑provided addresses.
- Provide essential network context: block height, mempool pressure, reorg alerts, and basic order book depth.
- Persist addresses and preferences across runs using OS‑native configuration.

### 3. Non‑Goals (for MVP)
- No buying/selling, trading, or account integrations.
- No on‑device key management, signing, or wallet operations.
- No Lightning channel management (beyond optional future read‑only features).

### 4. User Persona
- Long‑term Bitcoin holder who wants quick visibility into holdings and network conditions without managing a full node or exchange account.

### 5. Core User Stories
- As a holder, I want to see the current BTC price and ATH so I can gauge market conditions at a glance.
- As a holder, I want to add/remove my addresses once and see a single combined value so I know my total holdings.
- As a holder, I want to know the current block height and be alerted to significant reorgs (≥3 blocks) so I understand network stability.
- As a holder, I want to see how congested the network is (mempool %) to plan when to move coins.
- As a holder, I want a simple view of order book depth around mid‑price to sense immediate liquidity.

### 6. Scope (Intended Features)
- Current BTC price
- Current all‑time high (ATH)
- Current cumulative value of provided addresses
- Ability to add and remove addresses
- Current block count (height)
- Chain reorg alerts (≥3 blocks)
- Mempool size as a percentage of a single block
- Order book depth
- Address spending alerts
- Fiat currency selection
- Config stored in OS‑native directory

### 7. Functional Requirements
- F1 Price
  - Must fetch current BTC price in selected fiat.
  - Must return within 2 seconds on a typical broadband connection.
  - Must support a fallback data source if the primary fails.
- F2 ATH
  - Must display current ATH value and the ATH date.
  - Should also show percent off ATH when possible.
- F3 Address Book (add/remove/list)
  - Must allow adding and removing valid BTC addresses.
  - Must persist addresses in OS‑native config.
  - Must list stored addresses on demand.
- F4 Holdings Valuation
  - Must fetch confirmed balances for all stored addresses.
  - Must compute total BTC and convert to fiat using current price.
  - Should optionally include unconfirmed (mempool) deltas when requested.
- F5 Block Height
  - Must show the latest block height.
- F6 Chain Reorg Alerts
  - Must detect and alert on reorgs of depth ≥3.
  - Must avoid duplicate alerts during a session and across sessions (persist minimal state).
- F7 Mempool % of Block
  - Must obtain the current mempool size in virtual bytes and compute percentage vs a single block capacity (default 1,000,000 vB; configurable).
  - Must display the computed percentage and underlying figures.
- F8 Order Book Depth
  - Must aggregate cumulative bid/ask depth within specified percentage bands around mid‑price (e.g., ±1–2%).
  - Must identify which exchanges were used in the aggregation.
- F9 Address Spending Alerts
  - Must notify when any stored address spends funds (confirmed; mempool if available).
  - Must persist last‑seen events to prevent repeat notifications.
- F10 Fiat Selection
  - Must allow user to set a default fiat currency and honor it across commands.
- F11 Configuration
  - Must store settings in OS‑native config directory with human‑readable format.
  - Must handle first‑run initialization gracefully.

### 8. Non‑Functional Requirements
- Cross‑platform: Windows, macOS, Linux (including common shells/terminals).
- Performance: Most commands should return within 2–3 seconds; network‑heavy tasks may take up to 5–8 seconds.
- Resilience: Provider timeouts, retries with backoff, and fallbacks; partial data should degrade gracefully.
- Security & Privacy: No private keys; store only addresses and preferences. Avoid sending addresses to multiple providers unnecessarily.
- Observability: Optional verbose mode for diagnostics; no telemetry by default.

### 9. Data Sources (initial)
- Chain data preference: use user's Umbrel over LAN when configured and reachable.
  - Block height, recent blocks, mempool stats via Umbrel's mempool backend or Electrs/Esplora HTTP.
  - Address balances via Umbrel Electrs/Esplora if exposed; otherwise mempool.space (Esplora) fallback.
- Market data:
  - Price & ATH: primary CoinGecko; fallback Coinbase Spot.
  - Order book depth: selected exchange public APIs (e.g., Kraken default; Coinbase/Binance optional), no‑auth where possible.
- All providers must have published uptime and rate limits suitable for CLI usage.

### 10. Configuration (OS‑native)
- Storage locations (examples):
  - Windows: %AppData%/<app‑name>/config.json
  - macOS: ~/Library/Application Support/<app‑name>/config.json
  - Linux: ~/.config/<app‑name>/config.json
- Schema (minimum):
  - addresses: [string]
  - fiat: string (default: USD)
  - alerts: { reorg: boolean, spending: boolean }
  - state: { lastSeen: { reorgHash?: string, addressTx?: { [address]: string } } }
  - providers: { pricePrimary: string, priceFallback: string, exchanges: [string] }

### 11. CLI UX (high‑level)
- Commands (names indicative):
  - price: show current BTC price (respects fiat)
  - ath: show ATH value and date
  - addresses add/remove/list: manage watched addresses
  - balance: show cumulative balance and fiat value (option to include unconfirmed)
  - height: show current block height
  - reorg‑watch: monitor and alert on ≥3‑block reorgs
  - mempool: show mempool size as % of a single block
  - orderbook: show depth around mid‑price; configurable bands/exchanges
- Output modes: human‑readable default; JSON with a flag for scripting.
 - Surface which provider was used (e.g., Umbrel vs public) for transparency.

### 12. Error Handling Principles
- Timeouts and limited retries; fail fast with clear messages.
- Use fallback providers where defined; surface which provider was used.
- On partial data, return what’s available with warnings.

### 13. Milestones
- M1: Project setup, configuration storage, address book
- M2: Price, ATH, block height
- M3: Holdings valuation (balances + fiat conversion)
- M4: Mempool % of block
- M5: Order book depth
- M6: Reorg alerts and address spending alerts (watch mode, persistence)
- M7: Cross‑platform verification, reliability (timeouts/retries), polishing

### 14. Acceptance Criteria (per milestone highlights)
- M2 Price/ATH/Height
  - Price returns within 2 seconds and shows provider name; ATH shows value and date; height matches explorer within one block.
- M3 Holdings
  - Adding/removing addresses persists across runs; balance totals match explorer within 1 sat/balance endpoint rounding where applicable.
- M4 Mempool
  - Displays vB, assumed block capacity, and computed %; updates reflect provider data.
- M5 Order Book
  - Shows cumulative bid/ask within defined bands and identifies exchanges used.
- M6 Alerts
  - Reorg alert triggers on synthetic or real ≥3‑block events and does not duplicate; spending alerts fire once per new spend per address.

### 15. Open Questions
- Which exchanges to include by default for order book depth?
- Default polling interval for watch commands (e.g., 15s/30s/60s)?
- Should mempool % baseline be fixed at 1,000,000 vB or adaptive to recent block sizes?
- Should unconfirmed balances be included by default in holdings?
- Any additional fiat currencies to support out of the box?


