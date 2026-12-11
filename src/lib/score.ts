// Turns mentions and candles into a label, for any moment in time. The same
// code labels today live and replays past days for the track record.
import type { Candle, Label, Market, Mention, Outcome, Signal, Token } from "./types";

const H = 3600;
const DAY = 24 * H;

// Thresholds. Kept here so the About page can quote them.
export const RULES = {
  chatterMin: 2, // at least 2 mentions in 24h (searches return a sample, not every post)
  chatterRatio: 2, // and 2x the 7 day daily average
  priceMove: 0.15, // price moved 15% either way in 24h
  volumeRatio: 2, // or volume 2x its 7 day daily average
};

const t = (iso: string) => Math.floor(Date.parse(iso) / 1000);

export function chatterAt(mentions: Mention[], asOf: number) {
  let m24 = 0;
  let prior = 0;
  for (const m of mentions) {
    const ts = t(m.postedAt);
    if (ts > asOf) continue;
    if (ts > asOf - DAY) m24++;
    else if (ts > asOf - 8 * DAY) prior++;
  }
  const baseline = prior / 7;
  const ratio = (m24 + 1) / (baseline + 1);
  return { m24, baseline: round(baseline, 2), ratio: round(ratio, 2), rising: m24 >= RULES.chatterMin && ratio >= RULES.chatterRatio };
}

// Close of the last candle that opened before `at`.
export function priceAt(candles: Candle[], at: number): number | null {
  let p: number | null = null;
  for (const c of candles) {
    if (c[0] + H > at) break;
    if (c[4] > 0) p = c[4];
  }
  return p;
}

export function marketAt(candles: Candle[], asOf: number) {
  const now = priceAt(candles, asOf);
  const then = priceAt(candles, asOf - DAY);
  const change24 = now && then ? now / then - 1 : null;
  let v24 = 0;
  let vPrior = 0;
  let priorHours = 0;
  for (const c of candles) {
    const end = c[0] + H;
    if (end > asOf) break;
    if (end > asOf - DAY) v24 += c[5];
    else if (end > asOf - 8 * DAY) {
      vPrior += c[5];
      priorHours++;
    }
  }
  // A token younger than a week is compared with the days it has.
  const volBase = priorHours >= 24 ? vPrior / (priorHours / 24) : null;
  const volRatio = volBase && volBase > 0 ? v24 / volBase : null;
  const moving = (change24 != null && Math.abs(change24) >= RULES.priceMove) || (volRatio != null && volRatio >= RULES.volumeRatio);
  return { price: now, change24: change24 == null ? null : round(change24, 4), volRatio: volRatio == null ? null : round(volRatio, 2), moving };
}

export function label(chatter: boolean, market: boolean): Label {
  if (chatter && market) return "confirmed";
  if (chatter) return "chatter";
  if (market) return "price";
  return "quiet";
}

export function signalAt(tok: Token, mentions: Mention[], market: Market, asOf: number): Signal {
  const chatter = chatterAt(mentions, asOf);
  const m = marketAt(market.hourly, asOf);
  return { address: tok.address, symbol: tok.symbol, label: label(chatter.rising, m.moving), chatter, market: m };
}

// What the price did 24h and 72h after a label. null until that time has passed.
export function outcomeAt(candles: Candle[], asOf: number, now: number): Outcome {
  const base = priceAt(candles, asOf);
  const after = (h: number) => {
    if (asOf + h * H > now || !base) return null;
    const p = priceAt(candles, asOf + h * H);
    return p ? round(p / base - 1, 4) : null;
  };
  return { after24: after(24), after72: after(72) };
}

function round(n: number, d: number) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

// Stable JSON: sorted keys, so anyone can rebuild the same bytes and hash.
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .filter((k) => o[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}
