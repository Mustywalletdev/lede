// Reads and writes the JSON files in data/. Everything Lede knows lives there,
// committed to git, so every published label can be checked later.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Anchor, Edition, HistoryRow, Market, Mention, Token } from "./types";

export const DATA = path.join(process.cwd(), "data");

export async function readJson<T>(rel: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(DATA, rel), "utf8")) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson(rel: string, v: unknown) {
  const file = path.join(DATA, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(v, null, 1) + "\n");
}

export const tokensFile = () => readJson<Token[]>("tokens.json", []);
export const mentionsOf = (addr: string) => readJson<Mention[]>(`mentions/${addr}.json`, []);
export const marketOf = (addr: string) => readJson<Market | null>(`market/${addr}.json`, null);
export const historyFile = () => readJson<HistoryRow[]>("history.json", []);
export const anchorsFile = () => readJson<Anchor[]>("anchors.json", []);
export const editionOf = (date: string) => readJson<Edition | null>(`editions/${date}.json`, null);

export async function editionDates(): Promise<string[]> {
  try {
    return (await readdir(path.join(DATA, "editions")))
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .map((f) => f.slice(0, 10))
      .sort();
  } catch {
    return [];
  }
}
