// How an edition becomes the hash written on Solana. Anyone can repeat this:
// sha256 of the canonical JSON of data/editions/<date>.json.
import { canonical } from "./score";
import type { Edition } from "./types";

export const MEMO_TAG = "lede:v1";

export async function editionHash(e: Edition): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(e)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const memoFor = (e: Edition, hash: string) => `${MEMO_TAG} ${JSON.stringify({ d: e.date, h: hash, n: e.signals.length })}`;

export function explorerTx(sig: string, cluster: string) {
  return `https://explorer.solana.com/tx/${sig}${cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`}`;
}
