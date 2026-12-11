import Link from "next/link";
import { LiveChange, LivePrice, SinceLabel } from "@/components/live";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar, Delta, LabelChip } from "@/components/bits";
import { getSite, getToken, LABELS, type Day } from "@/lib/data";
import { ago, pct, price, shortAddr, shortDate, times, usd } from "@/lib/format";
import type { Mention } from "@/lib/types";

export async function generateStaticParams() {
  const site = await getSite();
  return site.tokens.map((t) => ({ address: t.address }));
}

export default function TokenPage({ params }: PageProps<"/token/[address]">) {
  return (
    <Suspense fallback={<p className="font-serif text-ink-2">Loading…</p>}>
      <TokenBody params={params} />
    </Suspense>
  );
}

async function TokenBody({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const data = await getToken(address);
  if (!data) notFound();
  const { token: t, mentions, history } = data;
  const s = t.signal;
  const now = Date.parse(t.daily.at(-1)?.day ?? "") + 86400e3;

  return (
    <div className="space-y-10">
      <Link href="/" className="smallcaps text-sm text-ink-3 hover:text-ink">
        ← Today
      </Link>
      <header className="flex flex-wrap items-center gap-4">
        <Avatar src={t.imageUrl} symbol={t.symbol} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-4xl font-semibold">{t.symbol}</h1>
          <p className="text-sm text-ink-2">
            {t.name} ·{" "}
            <a className="link num" href={`https://www.coingecko.com/en/coins/solana/${t.address}`} target="_blank" rel="noreferrer">
              {shortAddr(t.address)}
            </a>{" "}
            · {t.why === "watchlist" ? "on the watchlist" : t.why === "new" ? "found in new pools" : t.why === "chatter" ? "found in X posts sharing its contract address" : "found in CoinGecko trending pools"}
          </p>
        </div>
        <div className="text-right">
          <LabelChip label={s.label} size="lg" />
          <p className="text-xs text-ink-3">{LABELS[s.label].blurb}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-rule bg-rule sm:grid-cols-4 lg:grid-cols-7">
        {[
          ["Mentions 24h", String(s.chatter.m24)],
          ["7d daily avg", s.chatter.baseline.toFixed(1)],
          ["Price, live", <LivePrice key="p" address={t.address} fallback={s.market.price} />],
          ["Since label", <SinceLabel key="s" address={t.address} labelPrice={t.labelPrice ?? s.market.price} />],
          ["Price 24h", <LiveChange key="c" address={t.address} fallback={s.market.change24} />],
          ["Volume vs 7d", times(s.market.volRatio)],
          ["Liquidity", usd(t.liquidityUsd)],
        ].map(([k, v]) => [k as string, v as React.ReactNode] as const).map(([k, v]) => (
          <div key={k} className="bg-paper p-3">
            <p className="text-xs text-ink-3">{k}</p>
            <p className="num mt-1 text-xl">{v}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold">Talk against price, last 14 days</h2>
        <Chart days={t.daily} />
        <p className="mt-2 text-xs text-ink-3">Solid line: daily closing price, data by CoinGecko API. Dashed line: mentions a day.</p>
      </section>

      <section>
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold">How past labels played out</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-3">
                <th className="py-2 font-normal">Day</th>
                <th className="py-2 font-normal">Label</th>
                <th className="py-2 text-right font-normal">Mentions 24h</th>
                <th className="py-2 text-right font-normal">Price, prior 24h</th>
                <th className="py-2 text-right font-normal">24h after</th>
                <th className="py-2 text-right font-normal">72h after</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.asOf} className="border-t border-rule">
                  <td className="py-2">
                    {shortDate(h.asOf)}
                    {h.replayed && <span className="ml-2 text-xs text-ink-3">replayed</span>}
                  </td>
                  <td className="py-2">
                    <LabelChip label={h.label} />
                  </td>
                  <td className="num py-2 text-right">{h.chatter.m24}</td>
                  <td className="py-2 text-right">
                    <Delta v={h.market.change24}>{pct(h.market.change24)}</Delta>
                  </td>
                  <td className="py-2 text-right">
                    <Delta v={h.outcome.after24}>{h.outcome.after24 == null ? "pending" : pct(h.outcome.after24)}</Delta>
                  </td>
                  <td className="py-2 text-right">
                    <Delta v={h.outcome.after72}>{h.outcome.after72 == null ? "pending" : pct(h.outcome.after72)}</Delta>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-3">
          Replayed days were labelled afterwards from the posts Lede found, using the same rules. Live days were labelled on the day and anchored on Solana.
        </p>
      </section>

      <section>
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold">What people are saying</h2>
        {mentions.length === 0 ? (
          <p className="font-serif text-ink-2">No posts about {t.symbol} found on X or TikTok yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {mentions.slice(0, 30).map((m) => (
              <Post key={m.id} m={m} now={now} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const SRC = { x: "X", tiktok: "TikTok", reddit: "Reddit", youtube: "YouTube" } as const;
const SRC_COLOR = { x: "var(--price)", tiktok: "var(--ink)", reddit: "var(--chatter)", youtube: "var(--chatter)" } as const;

function Post({ m, now }: { m: Mention; now: number }) {
  const eng = [m.views != null && `${compact(m.views)} views`, m.likes != null && `${compact(m.likes)} likes`, m.comments != null && `${compact(m.comments)} comments`].filter(Boolean);
  return (
    <li className="py-3">
      <a href={m.url} target="_blank" rel="noreferrer" className="group block">
        <p className="text-xs text-ink-3">
          <span className="smallcaps font-medium" style={{ color: SRC_COLOR[m.source] }}>
            {SRC[m.source]}
          </span>{" "}
          · {m.author ?? "unknown"} · {ago(m.postedAt, now)}{m.dateEstimated ? " (date estimated)" : ""} {eng.length > 0 && `· ${eng.join(" · ")}`}
        </p>
        {m.title && <p className="mt-0.5 font-serif text-lg leading-snug group-hover:underline">{m.title}</p>}
        {m.text && <p className={`mt-0.5 line-clamp-2 text-sm ${m.title ? "text-ink-2" : "font-serif text-base group-hover:underline"}`}>{m.text}</p>}
      </a>
    </li>
  );
}

function compact(n: number) {
  return Intl.NumberFormat("en", { notation: "compact" }).format(n);
}

// Two lines on one chart: daily closing price (solid) and mentions a day
// (dashed), each on its own scale.
function Chart({ days }: { days: Day[] }) {
  const W = 900;
  const H = 240;
  const pad = { l: 40, r: 64, t: 12, b: 24 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxM = Math.max(1, ...days.map((d) => d.mentions));
  const closes = days.map((d) => d.close).filter((c): c is number => c != null);
  const lo = Math.min(...closes);
  const hi = Math.max(...closes);
  const step = iw / Math.max(1, days.length - 1);
  const x = (i: number) => pad.l + i * step;
  const y = (c: number) => pad.t + (hi === lo ? ih / 2 : ih - ((c - lo) / (hi - lo)) * ih);
  const ym = (m: number) => pad.t + ih - (m / maxM) * ih;
  const line = days.map((d, i) => (d.close == null ? null : `${x(i)},${y(d.close)}`)).filter(Boolean).join(" ");
  const talk = days.map((d, i) => `${x(i)},${ym(d.mentions)}`).join(" ");
  const anyTalk = days.some((d) => d.mentions > 0);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Closing price and mentions per day">
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + f * ih} y2={pad.t + f * ih} stroke="var(--rule)" strokeWidth={1} />
        ))}
        {anyTalk && (
          <>
            <polyline points={talk} fill="none" stroke="var(--chatter)" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
            <text x={pad.l - 6} y={pad.t + 4} textAnchor="end" className="num" fontSize={11} fill="var(--chatter)">
              {maxM}
            </text>
            <text x={pad.l - 6} y={pad.t + ih + 4} textAnchor="end" className="num" fontSize={11} fill="var(--chatter)">
              0
            </text>
          </>
        )}
        <polyline points={line} fill="none" stroke="var(--ink)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
        {closes.length > 0 && (
          <>
            <text x={W - pad.r + 6} y={y(hi) + 4} className="num" fontSize={11} fill="var(--ink-2)">
              {price(hi)}
            </text>
            <text x={W - pad.r + 6} y={y(lo) + 4} className="num" fontSize={11} fill="var(--ink-2)">
              {price(lo)}
            </text>
          </>
        )}
        {days.map((d, i) =>
          i % 2 === 0 ? (
            <text key={d.day} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
              {shortDate(d.day)}
            </text>
          ) : null,
        )}
      </svg>
      <div className="mt-1 flex gap-4 text-xs text-ink-2">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-ink" />
          Price
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-4 border-t-2 border-dashed border-chatter" />
          Mentions a day (X and TikTok)
        </span>
      </div>
    </div>
  );
}
