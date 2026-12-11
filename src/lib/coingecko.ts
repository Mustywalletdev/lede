// CoinGecko onchain API. Used by the collector scripts and by the site's
// /api/live route on the server. The key stays in server env vars and never
// reaches a browser.
import type { Candle } from "./types";

const BASE = "https://pro-api.coingecko.com/api/v3";
const NET = "solana";
export const SOL = "So11111111111111111111111111111111111111112";
// Quote and base assets that are never the story.
const SKIP = new Set([
  SOL,
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", // mSOL
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
]);

async function cg<T>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set");
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers: { accept: "application/json", "x-cg-pro-api-key": key },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path}`);
    return (await res.json()) as T;
  }
}

const num = (s: string | null | undefined) => (s == null || s === "" ? null : Number(s));

type Rel = { data: { id: string } | null };
type PoolRow = {
  attributes: { address: string; name: string; reserve_in_usd: string | null; volume_usd?: { h24: string } };
  relationships: { base_token: Rel; quote_token: Rel };
};
type TokenRow = { id: string; type: string; attributes: { address: string; name: string; symbol: string; image_url: string | null } };
type PoolList = { data: PoolRow[]; included?: TokenRow[] };

export type Found = { address: string; symbol: string; name: string; imageUrl: string | null; pool: string; reserve: number; volume24: number };

export const cleanSymbol = (s: string) => s.trim().replace(/^\$/, "");
const img = (u: string | null) => (u && !u.includes("missing") ? u : null);

// Wrapped coins, stablecoins and tokenized stocks: they trend on volume, but
// nobody posts about them the way they post about a memecoin.
const BORING_SYMBOL = /^(w?(eth|btc|sol)|cbbtc|\w*usd\w*|cash|eurc)$/i;
const BORING_NAME = /wrapped|wormhole|bridged|stablecoin|securities|xstock|tokenized/i;
export const isBoring = (symbol: string, name: string) => BORING_SYMBOL.test(cleanSymbol(symbol)) || BORING_NAME.test(name);

// The interesting side of each pool: the token that isn't SOL or a stablecoin.
function pick(list: PoolList): Found[] {
  const toks = new Map((list.included ?? []).filter((t) => t.type === "token").map((t) => [t.id, t.attributes]));
  const out: Found[] = [];
  for (const p of list.data) {
    const sides = [p.relationships.base_token.data?.id, p.relationships.quote_token.data?.id]
      .map((id) => (id ? toks.get(id) : undefined))
      .filter((t) => t && !SKIP.has(t.address) && !isBoring(t.symbol, t.name));
    const t = sides[0];
    if (!t) continue;
    out.push({
      address: t.address,
      symbol: cleanSymbol(t.symbol),
      name: t.name,
      imageUrl: img(t.image_url),
      pool: p.attributes.address,
      reserve: num(p.attributes.reserve_in_usd) ?? 0,
      volume24: num(p.attributes.volume_usd?.h24) ?? 0,
    });
  }
  return out;
}

export async function trendingTokens(): Promise<Found[]> {
  const r = await cg<PoolList>(`/onchain/networks/${NET}/trending_pools`, { include: "base_token,quote_token", duration: "24h" });
  return pick(r);
}

export async function newTokens(): Promise<Found[]> {
  const r = await cg<PoolList>(`/onchain/networks/${NET}/new_pools`, { include: "base_token,quote_token" });
  return pick(r);
}

// Every Solana token that trades under this ticker, most liquid first. Used to
// pin a cashtag on the right contract: a "$WIF" post is about the biggest WIF,
// not a copycat with the same ticker.
export async function tokensBySymbol(symbol: string): Promise<Found[]> {
  const r = await cg<PoolList>(`/onchain/search/pools`, { query: symbol, network: NET, include: "base_token,quote_token" });
  const best = new Map<string, Found>();
  for (const f of pick(r)) {
    if (f.symbol.toUpperCase() !== cleanSymbol(symbol).toUpperCase()) continue;
    const prev = best.get(f.address);
    if (prev) {
      prev.reserve += f.reserve;
      prev.volume24 += f.volume24;
    }
    else best.set(f.address, { ...f });
  }
  // By 24h volume: reported liquidity is easy to fake on copycat pools.
  return [...best.values()].sort((a, b) => b.volume24 - a.volume24);
}

type TokenInfo = {
  data: {
    attributes: { address: string; name: string; symbol: string; image_url: string | null; price_usd: string | null; fdv_usd: string | null; total_reserve_in_usd: string | null };
    relationships: { top_pools: { data: { id: string }[] } };
  };
};

export async function tokenInfo(address: string) {
  const r = await cg<TokenInfo>(`/onchain/networks/${NET}/tokens/${address}`, { include: "top_pools" });
  const a = r.data.attributes;
  return {
    address: a.address,
    name: a.name,
    symbol: cleanSymbol(a.symbol),
    imageUrl: img(a.image_url),
    priceUsd: num(a.price_usd),
    fdvUsd: num(a.fdv_usd),
    liquidityUsd: num(a.total_reserve_in_usd),
    pool: r.data.relationships.top_pools.data[0]?.id.replace(/^solana_/, "") ?? null,
  };
}

type Ohlcv = { data: { attributes: { ohlcv_list: Candle[] } } };

// Hourly candles for the token's price in USD, oldest first. 1000 hours is
// about 41 days: enough for a 7 day baseline plus replay and outcomes.
export async function hourlyCandles(pool: string, address: string): Promise<Candle[]> {
  const r = await cg<Ohlcv>(`/onchain/networks/${NET}/pools/${pool}/ohlcv/hour`, {
    aggregate: 1,
    limit: 1000,
    currency: "usd",
    token: address,
    include_empty_intervals: true,
  });
  return [...r.data.attributes.ohlcv_list].sort((a, b) => a[0] - b[0]);
}

export type Live = { price: number | null; change24: number | null; volume24: number | null; mcap: number | null };

// Current price, 24h change and volume for up to 100 tokens in one call.
export async function livePrices(addresses: string[]): Promise<Record<string, Live>> {
  type R = { data: { attributes: Record<"token_prices" | "h24_price_change_percentage" | "h24_volume_usd" | "market_cap_usd", Record<string, string | null> | undefined> } };
  const out: Record<string, Live> = {};
  for (let i = 0; i < addresses.length; i += 100) {
    const chunk = addresses.slice(i, i + 100);
    const r = await cg<R>(`/onchain/simple/networks/${NET}/token_price/${chunk.join(",")}`, {
      include_24hr_price_change: true,
      include_24hr_vol: true,
      include_market_cap: true,
    });
    const a = r.data.attributes;
    for (const addr of chunk) {
      const ch = num(a.h24_price_change_percentage?.[addr]);
      out[addr] = { price: num(a.token_prices?.[addr]), change24: ch == null ? null : ch / 100, volume24: num(a.h24_volume_usd?.[addr]), mcap: num(a.market_cap_usd?.[addr]) };
    }
  }
  return out;
}
