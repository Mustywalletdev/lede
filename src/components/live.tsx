"use client";
// Live prices from /api/live, refreshed every 30 seconds. Everything here falls
// back to the price in the day's edition until the first answer arrives.
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { pct, price } from "@/lib/format";

type Live = { price: number | null; change24: number | null; volume24: number | null; mcap: number | null };
type State = { at: string | null; prices: Record<string, Live> };

const Ctx = createContext<State>({ at: null, prices: {} });
const REFRESH = 30_000;

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ at: null, prices: {} });
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        if (!r.ok) return;
        const body = (await r.json()) as State;
        if (alive && Object.keys(body.prices).length) setState(body);
      } catch {
        // keep the last prices
      }
    };
    load();
    const id = setInterval(load, REFRESH);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

const useLive = (address: string) => useContext(Ctx).prices[address];

const tone = (v: number | null | undefined) => (v == null || Math.abs(v) < 0.0005 ? "text-ink-3" : v > 0 ? "text-confirmed" : "text-chatter");

// Briefly highlights a value when a refresh changes it.
function useFlash(v: number | null | undefined) {
  const prev = useRef(v);
  const [flash, setFlash] = useState<"" | "up" | "down">("");
  useEffect(() => {
    if (v != null && prev.current != null && v !== prev.current) {
      setFlash(v > prev.current ? "up" : "down");
      const id = setTimeout(() => setFlash(""), 1200);
      prev.current = v;
      return () => clearTimeout(id);
    }
    prev.current = v;
  }, [v]);
  return flash === "up" ? "bg-confirmed/15" : flash === "down" ? "bg-chatter/15" : "";
}

export function LivePrice({ address, fallback }: { address: string; fallback: number | null }) {
  const v = useLive(address)?.price ?? fallback;
  const flash = useFlash(v);
  return <span className={`num rounded-sm px-0.5 transition-colors duration-700 ${flash}`}>{price(v)}</span>;
}

export function LiveChange({ address, fallback }: { address: string; fallback: number | null }) {
  const live = useLive(address);
  const v = live ? live.change24 : fallback;
  return <span className={`num ${tone(v)}`}>{pct(v)}</span>;
}

// Move since the day's label was written, using the live price.
export function SinceLabel({ address, labelPrice }: { address: string; labelPrice: number | null }) {
  const now = useLive(address)?.price;
  const v = now != null && labelPrice ? now / labelPrice - 1 : null;
  return <span className={`num ${tone(v)}`}>{pct(v)}</span>;
}

export function LiveDot() {
  const { at } = useContext(Ctx);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-3" title={at ? `Prices from CoinGecko at ${new Date(at).toLocaleTimeString()}` : "Waiting for live prices"}>
      <span className={`inline-block size-1.5 rounded-full ${at ? "animate-pulse bg-confirmed" : "bg-ink-3"}`} />
      {at ? "Live prices" : "Edition prices"}
    </span>
  );
}

type TickerToken = { address: string; symbol: string; price: number | null; change24: number | null };

// The strip under the masthead: every token on the board, scrolling.
export function Ticker({ tokens }: { tokens: TickerToken[] }) {
  const { prices } = useContext(Ctx);
  if (tokens.length === 0) return null;
  const items = tokens.map((t) => {
    const l = prices[t.address];
    return { ...t, price: l?.price ?? t.price, change24: l ? l.change24 : t.change24 };
  });
  const row = (key: string) => (
    <div key={key} className="flex shrink-0 items-center gap-6 pr-6" aria-hidden={key === "b"}>
      {items.map((t) => (
        <Link key={key + t.address} href={`/token/${t.address}`} className="flex items-baseline gap-1.5 whitespace-nowrap hover:underline">
          <span className="font-medium">{t.symbol}</span>
          <span className="num text-ink-2">{price(t.price)}</span>
          <span className={`num ${tone(t.change24)}`}>{pct(t.change24)}</span>
        </Link>
      ))}
    </div>
  );
  return (
    <div className="ticker group relative overflow-hidden border-b border-rule py-1.5 text-xs">
      <div className="ticker-track flex w-max group-hover:[animation-play-state:paused]">
        {row("a")}
        {row("b")}
      </div>
    </div>
  );
}
