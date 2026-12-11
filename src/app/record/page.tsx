import { LabelChip } from "@/components/bits";
import { getHistory, LABEL_ORDER } from "@/lib/data";
import { pct } from "@/lib/format";
import type { HistoryRow, Label } from "@/lib/types";

const median = (xs: number[]) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function stats(rows: HistoryRow[], l: Label) {
  const r = rows.filter((x) => x.label === l);
  const a24 = r.map((x) => x.outcome.after24).filter((v): v is number => v != null);
  const a72 = r.map((x) => x.outcome.after72).filter((v): v is number => v != null);
  return {
    n: r.length,
    done: a72.length,
    med24: median(a24),
    med72: median(a72),
    big: a72.length ? a72.filter((v) => Math.abs(v) >= 0.1).length / a72.length : null,
    up: a72.length ? a72.filter((v) => v > 0).length / a72.length : null,
  };
}

export default async function Record() {
  const rows = await getHistory();
  const live = rows.filter((r) => !r.replayed);
  const replayed = rows.filter((r) => r.replayed);
  return (
    <div className="space-y-10">
      <header>
        <h1 className="font-serif text-4xl font-semibold">Track record</h1>
        <p className="mt-2 max-w-2xl font-serif text-lg text-ink-2">
          Every label Lede has given, and what the price did 24 and 72 hours later. This shows what happened next, not what will happen. A label is a reason to look closer.
        </p>
      </header>
      <Block title="Labelled live, anchored on Solana" rows={live} />
      <Block title="Replayed from past posts" rows={replayed} note="Rebuilt afterwards with the same rules, from the posts Lede could find. Search results lean towards recent posts, so older days can look quieter than they were." />
    </div>
  );
}

function Block({ title, rows, note }: { title: string; rows: HistoryRow[]; note?: string }) {
  return (
    <section>
      <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold">
        {title} <span className="num text-sm font-normal text-ink-3">{rows.length} labels</span>
      </h2>
      {rows.length === 0 ? (
        <p className="font-serif text-ink-2">None yet. The first live edition gets its 24 hour result a day after it is written.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-3">
                <th className="py-2 font-normal">Label</th>
                <th className="py-2 text-right font-normal">Labels</th>
                <th className="py-2 text-right font-normal">Median 24h after</th>
                <th className="py-2 text-right font-normal">Median 72h after</th>
                <th className="py-2 text-right font-normal">Moved 10%+ in 72h</th>
                <th className="py-2 text-right font-normal">Higher after 72h</th>
              </tr>
            </thead>
            <tbody>
              {LABEL_ORDER.map((l) => {
                const s = stats(rows, l);
                return (
                  <tr key={l} className="border-t border-rule">
                    <td className="py-2">
                      <LabelChip label={l} />
                    </td>
                    <td className="num py-2 text-right">{s.n}</td>
                    <td className="num py-2 text-right">{pct(s.med24)}</td>
                    <td className="num py-2 text-right">{pct(s.med72)}</td>
                    <td className="num py-2 text-right">{s.big == null ? "–" : `${Math.round(s.big * 100)}%`}</td>
                    <td className="num py-2 text-right">{s.up == null ? "–" : `${Math.round(s.up * 100)}% of ${s.done}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {note && <p className="mt-2 text-xs text-ink-3">{note}</p>}
      <p className="mt-1 text-xs text-ink-3">Prices: hourly closes, data by CoinGecko API.</p>
    </section>
  );
}
