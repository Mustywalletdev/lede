import { getAnchors } from "@/lib/data";
import { longDate } from "@/lib/format";
import { explorerTx, MEMO_TAG } from "@/lib/proof";

export default async function Proof() {
  const anchors = await getAnchors();
  const checked = anchors;
  return (
    <div className="space-y-10">
      <header>
        <h1 className="font-serif text-4xl font-semibold">Proof</h1>
        <p className="mt-2 max-w-2xl font-serif text-lg text-ink-2">
          Each day&apos;s labels are hashed and the hash is written to Solana with the Memo program. Anyone can check that a label existed before the price moved, and that it
          wasn&apos;t changed afterwards.
        </p>
      </header>

      <section>
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold">Editions on Solana</h2>
        {checked.length === 0 ? (
          <p className="font-serif text-ink-2">The first edition hasn&apos;t been anchored yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {[...checked].reverse().map((a) => (
              <li key={a.date} className="flex flex-wrap items-baseline justify-between gap-3 py-3">
                <div>
                  <p className="font-serif text-lg">{longDate(a.date)}</p>
                  <p className="num break-all text-xs text-ink-3">sha256 {a.hash}</p>
                </div>
                <div className="text-right text-sm">
                  <p className={a.ok ? "text-confirmed" : "text-chatter"}>{a.ok ? "✓ edition matches its hash" : "✗ edition does not match"}</p>
                  <p className="text-xs text-ink-2">
                    <a className="link" href={explorerTx(a.sig, a.cluster)} target="_blank" rel="noreferrer">
                      memo transaction
                    </a>{" "}
                    ·{" "}
                    <a className="link" href={`/editions/${a.date}.json`}>
                      edition JSON
                    </a>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="max-w-2xl space-y-3 text-sm text-ink-2">
        <h2 className="border-b border-ink pb-1 font-serif text-xl font-semibold text-ink">Check it yourself</h2>
        <p>
          1. Open the memo transaction. Its memo reads <code className="num text-ink">{MEMO_TAG} {"{"}&quot;d&quot;:date,&quot;h&quot;:hash,&quot;n&quot;:tokens{"}"}</code>, and the
          block time shows when it was written.
        </p>
        <p>
          2. Download the edition JSON. Write it with its keys sorted and no spaces (canonical JSON), then take its SHA-256. It equals <code className="num text-ink">h</code>.
        </p>
        <p>3. Each edition lists every token&apos;s label, mention counts and market numbers at that moment. If any of it were changed later, the hash would no longer match.</p>
      </section>
    </div>
  );
}
