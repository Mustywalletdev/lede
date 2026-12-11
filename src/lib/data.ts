// What the site reads. All of it comes from data/, written by the scripts, so
// pages are prerendered and the deployed app never calls an API with a key.
import { cacheLife } from "next/cache";
import { editionHash } from "./proof";
import { anchorsFile, editionOf, historyFile, mentionsOf, readJson } from "./store";
import type { Label, Signal, Source, Token } from "./types";

export type Day = {
  day: string;
  mentions: number;
  bySource: Partial<Record<Source, number>>;
  close: number | null;
  volume: number;
};
export type SiteToken = Token & { signal: Signal; liquidityUsd: number | null; fdvUsd: number | null; daily: Day[]; mentionCount: number; labelPrice?: number | null };
export type Site = { updatedAt: string; edition: string; tokens: SiteToken[] };

export async function getSite(): Promise<Site> {
  "use cache";
  cacheLife("hours");
  return readJson<Site>("site.json", { updatedAt: new Date(0).toISOString(), edition: "", tokens: [] });
}

export async function getToken(address: string) {
  "use cache";
  cacheLife("hours");
  const site = await getSite();
  const token = site.tokens.find((t) => t.address === address) ?? null;
  if (!token) return null;
  const [mentions, history] = await Promise.all([mentionsOf(address), historyFile()]);
  return { token, mentions, history: history.filter((h) => h.address === address) };
}

export async function getHistory() {
  "use cache";
  cacheLife("hours");
  return historyFile();
}

export async function getAnchors() {
  "use cache";
  cacheLife("hours");
  const anchors = await anchorsFile();
  return Promise.all(
    anchors.map(async (a) => {
      const edition = await editionOf(a.date);
      return { ...a, edition, ok: edition ? (await editionHash(edition)) === a.hash : false };
    }),
  );
}

export const LABELS: Record<Label, { name: string; blurb: string }> = {
  chatter: { name: "Chatter leads", blurb: "Talk is rising, price and volume are flat" },
  price: { name: "Price leads", blurb: "Price or volume moved, talk hasn't" },
  confirmed: { name: "Confirmed", blurb: "Talk and the market are moving together" },
  quiet: { name: "Quiet", blurb: "Nothing unusual on either side" },
};
export const LABEL_ORDER: Label[] = ["chatter", "price", "confirmed", "quiet"];
