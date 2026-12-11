// npm run score: label every tracked token as of now, write today's edition,
// replay past days for the track record, and build the file the site reads.
import { outcomeAt, signalAt } from "../src/lib/score";
import { anchorsFile, editionDates, editionOf, marketOf, mentionsOf, readJson, tokensFile, writeJson } from "../src/lib/store";
import type { Edition, HistoryRow, Market, Mention, Signal, Token } from "../src/lib/types";

const H = 3600;
const DAY = 24 * H;
const REPLAY_DAYS = 10;
const nowSec = Math.floor(Date.now() / 1000);
const asOf = nowSec - (nowSec % H);
const date = new Date(asOf * 1000).toISOString().slice(0, 10);

const tokens = await tokensFile();
// The collector decides who is on the board (data/tracked.json).
const list = await readJson<{ addresses: string[] } | null>("tracked.json", null);
const tracked = list ? list.addresses.flatMap((a) => tokens.filter((t) => t.address === a)) : tokens.filter((t) => t.why === "watchlist");
const data = new Map<string, { t: Token; mentions: Mention[]; market: Market }>();
for (const t of tracked) {
  const market = await marketOf(t.address);
  if (!market || market.hourly.length === 0) continue;
  data.set(t.address, { t, mentions: await mentionsOf(t.address), market });
}

// ---- today's edition ----
const anchored = new Set((await anchorsFile()).map((a) => a.date));
if (anchored.has(date)) {
  console.log(`edition ${date} is already anchored on Solana, so it stays as it is`);
} else {
  const signals: Signal[] = [...data.values()].map(({ t, mentions, market }) => signalAt(t, mentions, market, asOf));
  const edition: Edition = { v: 1, date, asOf: new Date(asOf * 1000).toISOString(), signals };
  await writeJson(`editions/${date}.json`, edition);
  console.log(`edition ${date}: ${signals.map((s) => `${s.symbol}=${s.label}`).join(", ")}`);
}

// ---- history: live editions, plus replayed days before Lede was watching ----
const rows: HistoryRow[] = [];
const liveKeys = new Set<string>();
const allMarkets = new Map<string, Market>();
for (const t of tokens) {
  const m = data.get(t.address)?.market ?? (await marketOf(t.address));
  if (m) allMarkets.set(t.address, m);
}
for (const d of await editionDates()) {
  const ed = await editionOf(d);
  if (!ed) continue;
  const at = Math.floor(Date.parse(ed.asOf) / 1000);
  for (const s of ed.signals) {
    const m = allMarkets.get(s.address);
    rows.push({ ...s, asOf: ed.asOf, replayed: false, outcome: m ? outcomeAt(m.hourly, at, nowSec) : { after24: null, after72: null } });
    liveKeys.add(`${s.address}:${d}`);
  }
}
for (const { t, mentions, market } of data.values()) {
  const first = market.hourly[0]?.[0] ?? nowSec;
  for (let k = 1; k <= REPLAY_DAYS; k++) {
    const at = asOf - k * DAY;
    const d = new Date(at * 1000).toISOString().slice(0, 10);
    if (liveKeys.has(`${t.address}:${d}`) || at - 8 * DAY < first) continue;
    rows.push({ ...signalAt(t, mentions, market, at), asOf: new Date(at * 1000).toISOString(), replayed: true, outcome: outcomeAt(market.hourly, at, nowSec) });
  }
}
rows.sort((a, b) => b.asOf.localeCompare(a.asOf));
await writeJson("history.json", rows);

// ---- site.json: everything the home and token pages need ----
// "Since label" counts from the morning edition's price, so a refresh during
// the day re-labels the board without moving that starting point.
const morning = new Map((await editionOf(date))?.signals.map((s) => [s.address, s.market.price]) ?? []);
const days = 14;
const dayStart = asOf - (asOf % DAY);
const site = {
  updatedAt: new Date().toISOString(),
  edition: date,
  tokens: [...data.values()].map(({ t, mentions, market }) => {
    const sig = signalAt(t, mentions, market, asOf);
    const daily = Array.from({ length: days }, (_, i) => {
      const from = dayStart - (days - 1 - i) * DAY;
      const to = from + DAY;
      const inDay = mentions.filter((m) => {
        const ts = Date.parse(m.postedAt) / 1000;
        return ts >= from && ts < to;
      });
      const closes = market.hourly.filter((c) => c[0] >= from && c[0] < to && c[4] > 0);
      return {
        day: new Date(from * 1000).toISOString().slice(0, 10),
        mentions: inDay.length,
        bySource: Object.fromEntries((["x", "tiktok", "youtube", "reddit"] as const).map((s) => [s, inDay.filter((m) => m.source === s).length])),
        close: closes.at(-1)?.[4] ?? null,
        volume: closes.reduce((s, c) => s + c[5], 0),
      };
    });
    return {
      ...t,
      signal: sig,
      liquidityUsd: market.liquidityUsd,
      fdvUsd: market.fdvUsd,
      daily,
      mentionCount: mentions.length,
      labelPrice: morning.get(t.address) ?? sig.market.price,
    };
  }),
};
await writeJson("site.json", site);
console.log(`history: ${rows.length} rows (${rows.filter((r) => r.replayed).length} replayed). site.json written.`);

// Editions are also served as static files, so anyone can download the exact
// data behind each hash at /editions/<date>.json.
const { cp, mkdir, writeFile } = await import("node:fs/promises");
await cp("data/editions", "public/editions", { recursive: true });

// Every post counted for each token on the board, served at
// /mentions/<address>.json so anyone can check the chatter numbers.
for (const { t, mentions } of data.values()) {
  await mkdir("public/mentions", { recursive: true });
  await writeFile(
    `public/mentions/${t.address}.json`,
    JSON.stringify(
      {
        token: { address: t.address, symbol: t.symbol, name: t.name },
        note: "Posts Lede matched to this token in the 14 days the site shows, newest first. Spam templates are already filtered out.",
        posts: mentions.filter((m) => Date.parse(m.postedAt) >= (dayStart - 13 * DAY) * 1000).map((m) => ({ source: m.source, url: m.url, author: m.author, postedAt: m.postedAt, dateEstimated: m.dateEstimated ?? false, matchedBy: m.matchedBy, title: m.title, text: m.text, likes: m.likes, comments: m.comments, views: m.views })),
      },
      null,
      1,
    ),
  );
}
