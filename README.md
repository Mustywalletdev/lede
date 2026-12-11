# Lede

**Did the talk or the price move first?**

Lede tracks Solana tokens across Reddit, YouTube and TikTok and lines the chatter up against CoinGecko price and volume. It shows which one moved first.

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

- **Trending and new pools** (`/onchain/networks/solana/trending_pools`, `new_pools`) pick the tokens to watch.
- **Token lookup** (`/onchain/networks/solana/tokens/{address}`) gives price, FDV, liquidity and the top pool.
- **Pool search** (`/onchain/search/pools`) settles which contract a ticker belongs to. A bare `$TICKER` that a much bigger Solana token also uses only counts when the post gives the contract address.
- **Hourly OHLCV** (`/onchain/networks/solana/pools/{pool}/ohlcv/hour`) gives the 24h move, the volume baseline, and the price 24h and 72h after every label.

## How Solana is used

Each day's labels (an *edition*) are hashed with SHA-256 over canonical JSON, and the hash is written onchain with the Memo program: `lede:v1 {"d":date,"h":hash,"n":tokens}`. The edition itself is served at `/editions/<date>.json`, so anyone can recompute the hash and check that no label was changed after the fact.

## Data sources

| Source | Data | Provider |
|---|---|---|
| Reddit, YouTube, TikTok | Search results | Monid free social API |
| Market | Prices, volume, liquidity, pools | CoinGecko API |

Monid's free tier allows 200 social calls a day. Lede tracks up to 15 tokens and caches every response for 12 hours.

## Run it

Requires Node 20+, a CoinGecko API key (Analyst plan), a Monid API key, and a little SOL for memo fees.

```bash
npm install
npm run keygen    # makes the ledger wallet, saved to .env.local (prints only the address)
npm run collect   # CoinGecko market data + Reddit/YouTube/TikTok search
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

The site only reads the files in `data/`. It never holds an API key.

## Limits

- Social data covers Reddit, YouTube and TikTok. X is not included.
- Free tier quotas cap tracking at about 15 tokens a day.
- Matching can miss posts that don't name the token clearly.
- Replayed labels are rebuilt from the posts found later. Search results lean towards recent posts.

Data by [CoinGecko API](https://www.coingecko.com/en/api). Social data via [Monid](https://monid.ai). MIT licence.
