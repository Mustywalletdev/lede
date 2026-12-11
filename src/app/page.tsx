import Link from "next/link";
import { Avatar, LabelChip, Spark } from "@/components/bits";
import { LiveChange, LiveDot, LivePrice, SinceLabel } from "@/components/live";
import { getAnchors, getSite, LABEL_ORDER, LABELS, type SiteToken } from "@/lib/data";
import { longDate, pct, times, usd } from "@/lib/format";
import { explorerTx } from "@/lib/proof";

export default async function Home() {
  const [site, anchors] = await Promise.all([getSite(), getAnchors()]);
  if (site.tokens.length === 0) return <p className="font-serif text-xl text-ink-2">The first edition hasn&apos;t been written yet.</p>;
  const anchor = anchors.find((a) => a.date === site.edition && a.cluster === "mainnet-beta") ?? anchors.find((a) => a.date === site.edition);
  const by = (l: string) => site.tokens.filter((t) => t.signal.label === l);
  const lead = [...by("chatter"), ...by("confirmed"), ...by("price")][0];

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-2 text-sm text-ink-2">
        <span className="font-serif italic">{longDate(site.edition)} edition</span>
        <span>
          <LiveDot /> · {site.tokens.length} Solana tokens ·{" "}
          {anchor ? (
            <a className="link" href={explorerTx(anchor.sig, anchor.cluster)} target="_blank" rel="noreferrer">
              anchored on Solana
            </a>
          ) : (
            "not anchored yet"
          )}
        </span>
      </div>

      <section className="grid gap-px overflow-hidden rounded-sm border border-rule bg-rule sm:grid-cols-4">
        {LABEL_ORDER.map((l) => (
          <div key={l} className="bg-paper p-4">
            <LabelChip label={l} />
            <p className="num mt-2 text-3xl">{by(l).length}</p>
            <p className="mt-1 text-xs text-ink-3">{LABELS[l].blurb}</p>
          </div>
        ))}
      </section>

      {lead && <LeadStory t={lead} />}

      {LABEL_ORDER.filter((l) => by(l).length > 0).map((l) => (
        <section key={l}>
          <h2 className="mb-2 flex items-baseline gap-3 border-b border-ink pb-1">
            <LabelChip label={l} size="lg" />
            <span className="text-xs text-ink-3">{LABELS[l].blurb}</span>
          </h2>
          <Table tokens={by(l)} />
        </section>
      ))}
      <p className="text-xs text-ink-3">
        Lines: daily closing price over the last 14 days, green if it ended higher and red if lower. Data by CoinGecko API.
      </p>
    </div>
  );
}

function LeadStory({ t }: { t: SiteToken }) {
  const s = t.signal;
  const headline =
    s.label === "chatter"
      ? `${t.symbol} is getting talked about, and the chart hasn't reacted`
      : s.label === "confirmed"
        ? `${t.symbol}: the talk and the money are moving together`
        : s.market.change24 != null && Math.abs(s.market.change24) >= 0.15
          ? `${t.symbol} ${s.market.change24 > 0 ? "rose" : "fell"} ${pct(Math.abs(s.market.change24), 0).replace("+", "")} and almost nobody is talking about it`
          : `${t.symbol} is trading ${times(s.market.volRatio)} its usual volume and almost nobody is talking about it`;
  return (
    <Link href={`/token/${t.address}`} className="group block border-b border-rule pb-8">
      <p className="smallcaps text-sm text-ink-3">The lede</p>
      <h1 className="mt-1 font-serif text-3xl leading-tight font-semibold group-hover:underline sm:text-4xl">{headline}</h1>
      <p className="mt-3 max-w-2xl font-serif text-lg text-ink-2">
        {s.chatter.m24} mention{s.chatter.m24 === 1 ? "" : "s"} in the last 24 hours against a 7 day average of {s.chatter.baseline.toFixed(1)} a day. Price{" "}
        {pct(s.market.change24)} over 24 hours, volume at {times(s.market.volRatio)} its weekly norm.
      </p>
      <div className="mt-4">
        <Spark days={t.daily} label={s.label} width={420} height={70} />
      </div>
    </Link>
  );
}

// Every section's table uses the same fixed columns, so they line up down the page.
const COLS: [string, string, string?][] = [
  ["Token", "w-[23%]"],
  ["Mentions 24h", "w-[9%]", "right"],
  ["vs 7d avg", "w-[8%]", "right"],
  ["Price", "w-[11%]", "right"],
  ["24h", "w-[8%]", "right"],
  ["Since label", "w-[9%]", "right"],
  ["Volume", "w-[7%]", "right"],
  ["Liquidity", "w-[9%]", "right"],
  ["14 days", "w-[16%]"],
];

function Table({ tokens }: { tokens: SiteToken[] }) {
  const cell = "py-2 align-middle";
  const r = `${cell} num text-right`;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] table-fixed text-sm">
        <colgroup>
          {COLS.map(([k, w]) => (
            <col key={k} className={w} />
          ))}
        </colgroup>
        <thead>
          <tr className="text-xs text-ink-3">
            {COLS.map(([k, , align]) => (
              <th
                key={k}
                className={`whitespace-nowrap py-2 font-normal ${align === "right" ? "text-right" : "text-left"} ${k === "14 days" ? "pl-6" : ""}`}
                title={k === "Since label" ? "Price move since this morning's edition was written" : undefined}
              >
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tokens.map((t) => (
            <tr key={t.address} className="border-t border-rule">
              <td className={cell}>
                <Link href={`/token/${t.address}`} className="flex min-w-0 items-center gap-2 hover:underline">
                  <Avatar src={t.imageUrl} symbol={t.symbol} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{t.symbol}</span>
                    <span className="block truncate text-xs text-ink-3">{t.name}</span>
                  </span>
                </Link>
              </td>
              <td className={r}>{t.signal.chatter.m24}</td>
              <td className={`${r} text-ink-2`}>{times(t.signal.chatter.ratio)}</td>
              <td className={r}>
                <LivePrice address={t.address} fallback={t.signal.market.price} />
              </td>
              <td className={r}>
                <LiveChange address={t.address} fallback={t.signal.market.change24} />
              </td>
              <td className={r}>
                <SinceLabel address={t.address} labelPrice={t.labelPrice ?? t.signal.market.price} />
              </td>
              <td className={`${r} text-ink-2`}>{times(t.signal.market.volRatio)}</td>
              <td className={`${r} text-ink-2`}>{usd(t.liquidityUsd)}</td>
              <td className={`${cell} pl-6`}>
                <Spark days={t.daily} label={t.signal.label} width={120} height={28} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
