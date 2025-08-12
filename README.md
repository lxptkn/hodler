# BTC CLI

Simple Bitcoin CLI tool. Work in progress.

## Install

- Dev (recommended while building locally):

```
git clone <this-repo>
cd btc
npm install
npm link
```

This creates a global shim so you can run `btc` from any terminal and directory (not just inside the project).

- Remove the global link later (optional):

```
npm unlink -g btc
```

After publishing to npm (optional), users can do:

```
npm i -g btc
```

### Prerequisites by OS

- Windows
  - Install Node.js LTS (>= 18):
    - With Winget: `winget install OpenJS.NodeJS.LTS`
  - Optional: enable Developer Mode (for symlinks used by `npm link`).
  - Verify: `node -v` and `npm -v`.

- macOS
  - Install Node.js LTS:
    - With Homebrew: `brew install node`
  - Verify: `node -v` and `npm -v`.

- Linux
  - Recommended: install via nvm (any distro):
    - `curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash`
    - Restart shell, then: `nvm install --lts` and `nvm use --lts`
  - Or use your distro package manager (versions may lag):
    - Debian/Ubuntu: `sudo apt-get install -y nodejs npm`
    - Fedora: `sudo dnf install -y nodejs npm`
  - Verify: `node -v` and `npm -v`.

## Development

Install dependencies and link the CLI:

```
npm install
npm link
```

Sanity check:

```
btc hello
```

Show config path and current config:

```
btc config
```

## Providers

By default, the tool uses public providers:
- Price/ATH: CoinGecko (primary), Coinbase (fallback)
- Chain/mempool/address: mempool.space (Esplora)
- Order book: Kraken (default)

Prefer using your own Umbrel (LAN) where possible for chain data. The CLI adds basic caching (short TTL) and retry/backoff for resilience.
- Example config values (do not commit these):
  - Umbrel mempool API base: `http://YOUR-UMBREL:4080/api`
  - Umbrel Electrs/Esplora HTTP: `http://YOUR-UMBREL:3002`

To set providers, run the CLI once (`btc config`) then edit the local config file path shown in the output. Keep your Umbrel host/IP private and on LAN/VPN only. If you don’t set Umbrel endpoints, the CLI will use public providers.

### Example commands

```
btc price                 # BTC/fiat and provider (add -f EUR, etc.)
btc ath                   # all-time high
btc height                # block height (Umbrel if set, else public)
btc mempool-pct           # mempool bytes as % of 1,000,000 vB (use -b to override)
btc orderbook -p 1        # order book depth within ±1% (default kraken)
btc orderbook -p 1 -e kraken,coinbase,bitstamp,gemini  # aggregate across exchanges
btc addr:add <addr>       # add address to local address book
btc addr:list             # list saved addresses
btc addr:remove <addr>    # remove address
btc balance               # value for saved addresses (or pass addresses)
btc balance:total         # cumulative total only (supports --json)
btc reorg-watch -i 30     # watch for ≥3-block reorgs (poll every 30s)
btc spend-watch -i 60     # watch saved addresses for new spends (poll every 60s)
btc fiat:set USD          # set default fiat used by commands (override with -f)
```

## First-time setup

1) Link the CLI (see Install) so `btc` is available in any terminal window.
2) Run `btc config` once and open the shown file path.
3) (Optional) Set Umbrel endpoints:
   - `mempoolApiBase`: http://YOUR-UMBREL:4080/api
   - `esploraBase`:    http://YOUR-UMBREL:4080
4) (Optional) Set your default fiat:
   - `btc fiat:set USD`

Notes
- On Windows, `npm link` creates a shim in your global npm bin; it’s on PATH by default with Node’s installer. If `btc` is not recognized, re-open the terminal or ensure the npm global bin is on PATH.


