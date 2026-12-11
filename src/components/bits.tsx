import type { Day } from "@/lib/data";
import { LABELS } from "@/lib/data";
import type { Label } from "@/lib/types";

const COLOR: Record<Label, string> = {
  chatter: "var(--chatter)",
  price: "var(--price)",
  confirmed: "var(--confirmed)",
  quiet: "var(--quiet)",
};

export function LabelChip({ label, size = "sm" }: { label: Label; size?: "sm" | "lg" }) {
  return (
    <span
      className={`smallcaps inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${size === "lg" ? "text-base" : "text-sm"}`}
      style={{ color: COLOR[label] }}
    >
      <span className="inline-block size-2 rounded-full" style={{ background: COLOR[label], opacity: label === "quiet" ? 0.5 : 1 }} />
      {LABELS[label].name}
    </span>
  );
}

export function Avatar({ src, symbol, size = 28 }: { src: string | null; symbol: string; size?: number }) {
  if (!src)
    return (
      <span className="grid shrink-0 place-items-center rounded-full bg-paper-2 font-serif text-xs text-ink-2" style={{ width: size, height: size }}>
        {symbol.slice(0, 2)}
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full bg-paper-2 object-cover" style={{ width: size, height: size }} />;
}

// Closing price as a line, green when it ended higher than it started and red when lower.
export function Spark({ days, width = 150, height = 36 }: { days: Day[]; width?: number; height?: number; label?: Label }) {
  const closes = days.map((d) => d.close).filter((c): c is number => c != null);
  if (closes.length < 2) return <svg width={width} height={height} aria-hidden />;
  const lo = Math.min(...closes);
  const hi = Math.max(...closes);
  const w = width / days.length;
  const pts = days
    .map((d, i) => (d.close == null ? null : `${(i + 0.5) * w},${hi === lo ? height / 2 : height - 3 - ((d.close - lo) / (hi - lo)) * (height - 6)}`))
    .filter(Boolean)
    .join(" ");
  const up = closes.at(-1)! >= closes[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="overflow-visible">
      <polyline points={pts} fill="none" stroke={up ? "var(--confirmed)" : "var(--chatter)"} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Delta({ v, children }: { v: number | null; children: React.ReactNode }) {
  const c = v == null || Math.abs(v) < 0.0005 ? "text-ink-3" : v > 0 ? "text-confirmed" : "text-chatter";
  return <span className={`num ${c}`}>{children}</span>;
}
