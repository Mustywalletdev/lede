import { LabelChip } from "@/components/bits";
import { LABEL_ORDER, LABELS } from "@/lib/data";
import { RULES } from "@/lib/score";

const steps = [
  ["Discover", "Pull trending and new Solana pools from the CoinGecko onchain API, add tokens whose contract addresses people are sharing on X, and keep a small watchlist of well known tokens. Up to 30 a day: a new token keeps its place for 3 days, then stays only while people are still posting about it."],
  ["Listen", "Search X and TikTok for each token's posts from the last two days through Monid's free social API."],
  ["Match", "Tie each post to the right contract. A bare ticker that a much bigger Solana token also uses only counts when the post gives the contract address."],
  ["Score", "Count mentions in the last 24 hours and compare them with the token's own 7 day daily average."],
  ["Compare", "Line that up with price change and volume from CoinGecko hourly candles."],
  ["Label", "Chatter leads, Price leads, Confirmed or Quiet."],
  ["Record", "Hash the day's labels and write the hash to Solana with the Memo program."],
  ["Review", "Check every label against the price 24 and 72 hours later."],
];

export default function How() {
  return (
    <div className="max-w-3xl space-y-10">
      <header>
        <h1 className="font-serif text-4xl font-semibold">How it works</h1>
        <p className="mt-2 font-serif text-lg text-ink-2">
          Most traders meet a token once it is already moving. Price tools show what already happened, and social tools show noise without saying whether the market has
          reacted. Lede puts both on one page, so you can see which one moved first.
        </p>
      </header>

      <section>
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold">The four labels</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-3">
              <th className="py-2 font-normal">Label</th>
              <th className="py-2 font-normal">Talk</th>
              <th className="py-2 font-normal">Price or volume</th>
              <th className="py-2 font-normal">What it can mean</th>
            </tr>
          </thead>
          <tbody>
            {LABEL_ORDER.map((l) => (
              <tr key={l} className="border-t border-rule">
                <td className="py-2">
                  <LabelChip label={l} />
                </td>
                <td className="py-2">{l === "chatter" || l === "confirmed" ? "Rising" : "Flat"}</td>
                <td className="py-2">{l === "price" || l === "confirmed" ? "Moving" : "Flat"}</td>
                <td className="py-2 text-ink-2">{LABELS[l].blurb}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-4 space-y-1 text-sm text-ink-2">
          <li>
            <b className="text-ink">Talk is rising</b> when a token has at least {RULES.chatterMin} mentions in 24 hours and that is {RULES.chatterRatio}× its 7 day daily average or more.
          </li>
          <li>
            <b className="text-ink">The market is moving</b> when the price changed {RULES.priceMove * 100}% or more either way in 24 hours, or 24 hour volume is {RULES.volumeRatio}× its 7
            day daily average or more.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold">Each day</h2>
        <ol className="space-y-2">
          {steps.map(([k, v], i) => (
            <li key={k} className="flex gap-3 text-sm">
              <span className="num w-5 shrink-0 text-ink-3">{i + 1}</span>
              <span>
                <b>{k}.</b> <span className="text-ink-2">{v}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-2 text-sm text-ink-2">
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold text-ink">CoinGecko data at work</h2>
        <p>
          <b className="text-ink">Trending and new pools</b> decide which tokens to watch. <b className="text-ink">Token and pool lookups</b> give price, FDV and liquidity, even for
          tokens that only trade on Solana DEXs. <b className="text-ink">Pool search</b> settles which contract a ticker belongs to. <b className="text-ink">Hourly OHLCV</b> gives the
          24 hour move, the volume baseline, and the price 24 and 72 hours after every label.
        </p>
      </section>

      <section className="space-y-2 text-sm text-ink-2">
        <h2 className="mb-3 border-b border-ink pb-1 font-serif text-xl font-semibold text-ink">Limits</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Social data covers X and TikTok. X search runs through Google and returns at most 10 posts, so a busy token reads as 10 or more.</li>
          <li>Free tier quotas cap Lede at 30 tokens a day, and each search returns a sample of recent posts rather than every post. Older days also include Reddit and YouTube posts from before Lede switched to X.</li>
          <li>Matching can miss posts that don&apos;t name the token clearly.</li>
          <li>A label is a reason to look closer, not a prediction. Lede places no trades and nothing here is financial advice.</li>
        </ul>
      </section>
    </div>
  );
}
