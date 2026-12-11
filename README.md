# Lede

**Did the talk or the price move first?**

Lede tracks up to 30 Solana tokens across X and TikTok and lines the chatter up against CoinGecko price and volume. It shows which one moved first, and writes each day's labels to Solana mainnet so they can't be changed afterwards.

**Live:** https://ledexyz.vercel.app

Built for the **Long Tail hackathon** (CoinGecko API x Superteam), **Trading & Financial Markets** track.

> Paper signals only. Lede places no trades, and nothing here is financial advice or a prediction.

## Labels

| Label | Talk | Price / volume | What it can mean |
|---|---|---|---|
| **Chatter leads** | Rising | Flat | People are noticing it before the market reacts |
| **Price leads** | Flat | Moving | Something is moving it and nobody is saying why |
| **Confirmed** | Rising | Moving | Attention and money are moving together |
| **Quiet** | Flat | Flat | Nothing to see yet |

- Talk is rising when a token has 2+ mentions in 24h, at 2× or more of its 7 day daily average.
- The market is moving when the price changed 15%+ either way in 24h, or 24h volume is 2× or more of its 7 day daily average.

## How CoinGecko API is used

- **Trending and new pools** (`/onchain/networks/solana/trending_pools`, `new_pools`) bring in tokens to watch.
- **Token price** (`/onchain/simple/networks/solana/token_price`) feeds the live price strip and the "Since label" column. One call covers the whole board, cached for 20 seconds and shared by every visitor (`/api/live`).
- **Token lookup** (`/onchain/networks/solana/tokens/{address}`) gives price, FDV, liquidity and the top pool.
- **Pool search** (`/onchain/search/pools`) settles which contract a ticker belongs to. A bare `$TICKER` that a much bigger Solana token also uses only counts when the post gives the contract address.
- **Hourly OHLCV** (`/onchain/networks/solana/pools/{pool}/ohlcv/hour`) gives the 24h move, the volume baseline, and the price 24h and 72h after every label.

## How Solana is used

Each morning's labels (an *edition*) are hashed with SHA-256 over canonical JSON, and the hash is written to Solana mainnet with the Memo program: `lede:v1 {"d":date,"h":hash,"n":tokens}`. The edition itself is served at `/editions/<date>.json`, so anyone can recompute the hash and check that no label was changed after the fact. The [Proof page](https://ledexyz.vercel.app/proof) does that check and links every transaction.

Ledger wallet: [`BZaRCTRx8W4ESLk6xvEZhhk4VHYFhJKfYY2TqasWrCDG`](https://explorer.solana.com/address/BZaRCTRx8W4ESLk6xvEZhhk4VHYFhJKfYY2TqasWrCDG). The first two editions (10 and 11 December) were written to devnet on the day while Lede was being tested, then to mainnet on 11 December.

## Which tokens

Up to 30 a day. New ones come from X posts sharing a contract address, CoinGecko trending pools and new pools, alongside a small watchlist (BONK, WIF, POPCAT, Fartcoin, PENGU). A new token keeps its place for 3 days, then stays only while people are still posting about it. Wrapped coins, stablecoins and tokenized stocks are left out.

## Daily schedule (GitHub Actions, UTC)

| Time | What runs |
|---|---|
| 06:23 | Pick the board, CoinGecko data, first batch of X and TikTok searches |
| 07:37 | Remaining searches, label, anchor the edition on Solana |
| 13:17, 19:17, 01:17 | Refresh: search X again and re-label the board (the anchored edition is never changed) |

Each run commits the data and Vercel redeploys.

## Data sources

| Source | Data | Provider |
|---|---|---|
| X, TikTok | Posts from the last two days (X) and the last week (TikTok) | Monid free social API |
| Market | Prices, volume, liquidity, pools | CoinGecko API |

Monid's free tier allows 50 social calls an hour and 200 a day, which is why the morning run is split in two. Every token page has a Sources section with the pool its prices come from and a download of every post counted (`/mentions/<address>.json`).

## Run it

Requires Node 20+, a CoinGecko API key (Analyst plan), a Monid API key, and a little SOL for memo fees.

```bash
npm install
npm run keygen    # makes the ledger wallet, saved to .env.local (prints only the address)
npm run collect   # CoinGecko market data + X and TikTok search (--refresh: X only)
npm run score     # labels, today's edition, track record
npm run anchor    # writes today's edition hash to Solana
npm run dev
```

`.env.local`:

```
COINGECKO_API_KEY=
MONID_API_KEY=
SOLANA_CLUSTER=mainnet-beta   # or devnet
SOLANA_RPC_URL=               # optional
LEDE_SECRET_KEY=              # set by npm run keygen
```

Pages read the files in `data/`. The only live call is `/api/live`, which needs `COINGECKO_API_KEY` set on the server. No key ever reaches the browser.

## Limits

- Social data covers X and TikTok. X search runs through Google and returns at most 10 posts, so a busy token reads as 10 or more.
- Free tier quotas cap tracking at 30 tokens a day.
- Days before 11 December also include Reddit and YouTube posts from before Lede switched to X.
- Matching can miss posts that don't name the token clearly.
- Replayed labels are rebuilt from the posts found later. Search results lean towards recent posts.

Data by [CoinGecko API](https://www.coingecko.com/en/api). Social data via [Monid](https://monid.ai). MIT licence.
