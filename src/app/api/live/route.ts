// Live prices for every token on the board, straight from CoinGecko. One
// upstream call covers all of them and is shared by every visitor for 20
// seconds, so traffic never multiplies CoinGecko calls.
import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { livePrices } from "@/lib/coingecko";
import { getSite } from "@/lib/data";

async function snapshot() {
  "use cache";
  cacheLife({ stale: 20, revalidate: 20, expire: 120 });
  const site = await getSite();
  try {
    return { at: new Date().toISOString(), prices: await livePrices(site.tokens.map((t) => t.address)) };
  } catch {
    return { at: new Date().toISOString(), prices: {} };
  }
}

export async function GET() {
  await connection();
  return Response.json(await snapshot(), { headers: { "cache-control": "public, max-age=15" } });
}
