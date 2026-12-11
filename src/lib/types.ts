// Shapes of the JSON files in data/. The collector scripts write them and the
// site only reads them, so the deployed site never holds an API key.

export type Source = "x" | "tiktok" | "reddit" | "youtube";
export type Label = "chatter" | "price" | "confirmed" | "quiet";

export type Token = {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  pool: string; // most liquid pool, used for candles
  why: "watchlist" | "trending" | "new" | "chatter";
  addedAt: string; // ISO
};

export type Mention = {
  id: string; // source:id
  source: Source;
  url: string;
  author: string | null;
  title: string | null;
  text: string;
  postedAt: string; // ISO
  likes: number | null;
  comments: number | null;
  views: number | null;
  matchedBy: "address" | "cashtag" | "name" | "transcript";
  dateEstimated?: boolean; // Reddit gave no date: estimated from the post id
  fetchedAt: string;
};

// [timestamp seconds, open, high, low, close, volume]
export type Candle = [number, number, number, number, number, number];

export type Market = {
  address: string;
  priceUsd: number | null;
  fdvUsd: number | null;
  liquidityUsd: number | null;
  hourly: Candle[]; // oldest first
  updatedAt: string;
};

export type Signal = {
  address: string;
  symbol: string;
  label: Label;
  chatter: { m24: number; baseline: number; ratio: number; rising: boolean };
  market: { price: number | null; change24: number | null; volRatio: number | null; moving: boolean };
};

// One day's signal set. This exact object, serialised by canonical(), is what
// gets hashed and written to Solana.
export type Edition = {
  v: 1;
  date: string; // YYYY-MM-DD (UTC)
  asOf: string; // ISO, the moment the labels describe
  signals: Signal[];
};

export type Outcome = { after24: number | null; after72: number | null };

export type HistoryRow = Signal & {
  asOf: string;
  replayed: boolean; // true = rebuilt from posts found later, not labelled live
  outcome: Outcome;
};

export type Anchor = { date: string; hash: string; sig: string; cluster: string; at: string };
