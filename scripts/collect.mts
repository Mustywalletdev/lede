// npm run collect: pick the tokens to watch, pull their market data from
// CoinGecko, then search Reddit, YouTube and TikTok for them through Monid.
// Usage: npm run collect [-- --market-only] [-- --budget=45]
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { cleanSymbol, hourlyCandles, newTokens, tokenInfo, tokensBySymbol, trendingTokens, type Found } from "../src/lib/coingecko";
import { isSpam, matchToken, queries } from "../src/lib/match";
import { hasMonid, run } from "../src/lib/monid";
import { mentionsOf, tokensFile, writeJson } from "../src/lib/store";
import type { Mention, Source, Token } from "../src/lib/types";

const args = process.argv.slice(2);
const MARKET_ONLY = args.includes("--market-only");
const BUDGET = Number(args.find((a) => a.startsWith("--budget="))?.split("=")[1] ?? 45);
const MAX_TOKENS = 15;
const TRENDING_DAYS = 3; // a trending token stays tracked this long after it was added
const now = new Date();
const nowIso = now.toISOString();

// Well-known Solana tokens with a steady social life. They give the baseline
// something to compare against while trending tokens come and go.
const WATCHLIST = [
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", // BONK
  "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", // WIF
  "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", // POPCAT
  "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", // Fartcoin
  "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", // PENGU
];

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function pickTokens(): Promise<Token[]> {
  const known = new Map((await tokensFile()).map((t) => [t.address, { ...t, symbol: cleanSymbol(t.symbol) }]));
  for (const addr of WATCHLIST) {
    if (known.has(addr)) continue;
    const i = await tokenInfo(addr);
    if (!i.pool) continue;
    known.set(addr, { address: addr, symbol: i.symbol, name: i.name, imageUrl: i.imageUrl, pool: i.pool, why: "watchlist", addedAt: nowIso });
  }
  const fresh = (t: Token) => t.why === "watchlist" || now.getTime() - Date.parse(t.addedAt) < TRENDING_DAYS * 864e5;
  let tracked = [...known.values()].filter(fresh);

  const add = (f: Found, why: Token["why"]) => {
    if (tracked.length >= MAX_TOKENS || known.has(f.address) || f.reserve < 25_000) return;
    const t: Token = { address: f.address, symbol: f.symbol, name: f.name, imageUrl: f.imageUrl, pool: f.pool, why, addedAt: nowIso };
    known.set(f.address, t);
    tracked.push(t);
  };
  const [trending, newest] = await Promise.all([trendingTokens(), newTokens()]);
  log(`trending: ${trending.map((t) => t.symbol).join(", ")}`);
  for (const f of trending) add(f, "trending");
  // New pools are mostly noise. Only the ones already trading real volume.
  for (const f of newest.filter((f) => f.volume24 > 250_000).slice(0, 2)) add(f, "new");

  tracked = tracked.slice(0, MAX_TOKENS);
  await writeJson("tokens.json", [...known.values()]);
  return tracked;
}

async function collectMarket(tokens: Token[]) {
  for (const t of tokens) {
    try {
      const [info, hourly] = await Promise.all([tokenInfo(t.address), hourlyCandles(t.pool, t.address)]);
      await writeJson(`market/${t.address}.json`, {
        address: t.address,
        priceUsd: info.priceUsd,
        fdvUsd: info.fdvUsd,
        liquidityUsd: info.liquidityUsd,
        hourly,
        updatedAt: nowIso,
      });
      log(`market ${t.symbol}: ${hourly.length} hourly candles`);
    } catch (e) {
      log(`market ${t.symbol} failed: ${(e as Error).message}`);
    }
  }
}

// ---- social ----

// Every Monid response is cached on disk for 12 hours, so a rerun on the same
// day costs no quota.
const CACHE = path.join(process.cwd(), ".cache", "monid");
let spent = 0;

async function cached<T>(endpoint: string, input: Record<string, unknown>): Promise<T | null> {
  const key = createHash("sha1").update(endpoint + JSON.stringify(input)).digest("hex").slice(0, 16);
  const file = path.join(CACHE, `${key}.json`);
  try {
    const hit = JSON.parse(await readFile(file, "utf8")) as { at: number; out: T | null };
    if (Date.now() - hit.at < 12 * 3600e3) return hit.out;
  } catch {
    // not cached
  }
  if (spent >= BUDGET) throw new Error("budget");
  spent++;
  const out = await run<T>(endpoint, input);
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, JSON.stringify({ at: Date.now(), endpoint, input, out }));
  return out;
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : null);
const n = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v !== "" && !isNaN(+v) ? +v : null);
const authorOf = (a: unknown) => (typeof a === "string" ? a : a && typeof a === "object" ? (str((a as Raw).handle) ?? str((a as Raw).name) ?? str((a as Raw).username)) : null);
const listOf = (out: unknown, ...keys: string[]): Raw[] => {
  if (Array.isArray(out)) return out as Raw[];
  for (const k of keys) {
    const v = (out as Raw | null)?.[k];
    if (Array.isArray(v)) return v as Raw[];
  }
  return [];
};

function toMention(source: Source, r: Raw): Omit<Mention, "matchedBy"> | null {
  const id = str(r.id) ?? (typeof r.id === "number" ? String(r.id) : null);
  let postedAt = str(r.postedAt) ?? str(r.createdAt) ?? str(r.created_at);
  if (postedAt && isNaN(Date.parse(postedAt))) postedAt = null;
  // Reddit often leaves the date out. It is estimated afterwards from the post id.
  if (!id || (!postedAt && source !== "reddit")) return null;
  const title = str(r.title);
  const body = str(r.text) ?? str(r.selftext) ?? str(r.body) ?? str(r.description) ?? "";
  return {
    id: `${source}:${id}`,
    source,
    url: str(r.url) ?? str(r.permalink) ?? "",
    author: authorOf(r.author) ?? str(r.subreddit),
    title,
    text: body.slice(0, 600),
    postedAt: postedAt ? new Date(postedAt).toISOString() : "",
    likes: n(r.likes) ?? n(r.score) ?? n(r.upvotes),
    comments: n(r.comments) ?? n(r.numComments) ?? n(r.num_comments),
    views: n(r.views),
    fetchedAt: nowIso,
  };
}

const symbolOwner = new Map<string, Promise<Found[]>>();
// True when the ticker belongs to a different, much bigger token, so a bare
// "$SYM" post is probably about that one.
async function tickerTaken(t: Token): Promise<boolean> {
  const key = t.symbol.toUpperCase();
  if (!symbolOwner.has(key)) symbolOwner.set(key, tokensBySymbol(t.symbol).catch(() => []));
  const list = await symbolOwner.get(key)!;
  const top = list[0];
  if (!top || top.address === t.address) return false;
  const ours = list.find((f) => f.address === t.address)?.volume24 ?? 0;
  return top.volume24 > ours * 3;
}

async function searches(t: Token): Promise<[Source, string, Record<string, unknown>][]> {
  const q = queries(t);
  return [
    // Newest first: the 24 hour window needs recent posts more than popular old ones.
    ["tiktok", "/free/tiktok/search", { query: q.tiktok, limit: 20, postedWithin: "this-month", sortBy: "date-posted" }],
    ["youtube", "/free/youtube/search", { query: q.youtube, limit: 10 }],
    // Reddit needs every word of the query in the post, so the bare ticker is widest.
    ["reddit", "/free/reddit/search", { query: q.reddit, limit: 10, postedWithin: "this-month" }],
  ];
}

async function collectSocial(tokens: Token[]) {
  const jobs: { t: Token; source: Source; endpoint: string; input: Record<string, unknown> }[] = [];
  for (const t of tokens) for (const [source, endpoint, input] of await searches(t)) jobs.push({ t, source, endpoint, input });
  const found = new Map<string, Mention[]>();
  const redditDated: [number, number][] = []; // [id as a number, posted ms]
  let i = 0;
  const worker = async () => {
    while (i < jobs.length) {
      const j = jobs[i++];
      try {
        const out = await cached<unknown>(j.endpoint, j.input);
        const items = listOf(out, "videos", "posts", "results", "items");
        const taken = await tickerTaken(j.t);
        let kept = 0;
        for (const r of items) {
          const m = toMention(j.source, r);
          if (!m) continue;
          if (m.source === "reddit" && m.postedAt) redditDated.push([parseInt(m.id.slice(7), 36), Date.parse(m.postedAt)]);
          // A crypto subreddit counts as crypto context for the match.
          const sub = str(r.subreddit);
          const hint = sub && /crypto|solana|coin|defi|degen|altcoin|pump/i.test(sub) ? " crypto" : "";
          const by = matchToken(`${m.title ?? ""}\n${m.text}${hint}`, j.t);
          if (!by || (taken && by !== "address") || isSpam(`${m.title ?? ""} ${m.text}`)) continue;
          const arr = found.get(j.t.address) ?? [];
          arr.push({ ...m, matchedBy: by });
          found.set(j.t.address, arr);
          kept++;
        }
        log(`${j.source} ${j.t.symbol}: ${items.length} results, ${kept} about this token${taken ? " (ticker shared with a bigger token: address only)" : ""}`);
      } catch (e) {
        if ((e as Error).message === "budget") return;
        log(`${j.source} ${j.t.symbol} failed: ${(e as Error).message}`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  estimateRedditDates(found, redditDated);

  for (const t of tokens) {
    const prev = await mentionsOf(t.address);
    const byId = new Map(prev.map((m) => [m.id, m]));
    for (const m of found.get(t.address) ?? []) byId.set(m.id, { ...byId.get(m.id), ...m });
    const all = [...byId.values()].sort((a, b) => b.postedAt.localeCompare(a.postedAt));
    await writeJson(`mentions/${t.address}.json`, all);
  }
  log(`Monid calls spent this run: ${spent} of ${BUDGET}`);
}

// Reddit post ids are base 36 numbers handed out in order, so an undated
// post's time can be read off the dated posts around it.
function estimateRedditDates(found: Map<string, Mention[]>, known: [number, number][]) {
  const pts = [...new Map(known).entries()].sort((a, b) => a[0] - b[0]);
  for (const [k, arr] of found) {
    found.set(
      k,
      arr.flatMap((m) => {
        if (m.postedAt) return [m];
        if (pts.length < 2) return [];
        const x = parseInt(m.id.slice(7), 36);
        let i = pts.findIndex((p) => p[0] >= x);
        if (i === -1) i = pts.length - 1;
        if (i === 0) i = 1;
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        const ms = Math.min(Date.now(), x1 === x0 ? y0 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0));
        return isFinite(ms) ? [{ ...m, postedAt: new Date(ms).toISOString(), dateEstimated: true }] : [];
      }),
    );
  }
}

const tokens = await pickTokens();
log(`tracking ${tokens.length}: ${tokens.map((t) => t.symbol).join(", ")}`);
await collectMarket(tokens);
if (MARKET_ONLY) log("market only: skipped social");
else if (!hasMonid()) log("MONID_API_KEY is not set: skipped social");
else await collectSocial(tokens);
