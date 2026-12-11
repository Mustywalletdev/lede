import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import Link from "next/link";
import { LiveProvider, Ticker } from "@/components/live";
import { ThemeSwitch, themeScript } from "@/components/theme";
import { getSite } from "@/lib/data";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const serif = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Lede: did the talk or the price move first?",
  description:
    "Lede tracks Solana tokens across X and TikTok and lines the chatter up against CoinGecko price and volume, to show which one moved first.",
};

const nav = [
  ["/", "Today"],
  ["/record", "Track record"],
  ["/proof", "Proof"],
  ["/how", "How it works"],
] as const;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const site = await getSite();
  const strip = site.tokens.map((t) => ({ address: t.address, symbol: t.symbol, price: t.signal.market.price, change24: t.signal.market.change24 }));
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${serif.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        <LiveProvider>
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <header className="relative border-b-4 border-double border-ink pt-6 pb-3 text-center">
            <div className="absolute top-3 right-0">
              <ThemeSwitch />
            </div>
            <Link href="/" className="font-serif text-6xl font-semibold tracking-tight sm:text-7xl">
              Lede
            </Link>
            <p className="mt-1 font-serif text-lg italic text-ink-2">Did the talk or the price move first?</p>
            <nav className="mt-4 flex justify-center gap-5 border-t border-rule pt-2 text-sm sm:gap-8">
              {nav.map(([href, name]) => (
                <Link key={href} href={href} className="smallcaps text-ink-2 hover:text-ink">
                  {name}
                </Link>
              ))}
            </nav>
            <Ticker tokens={strip} />
          </header>
          <main className="py-8">{children}</main>
          <footer className="border-t border-rule py-6 text-xs text-ink-3">
            <p>
              Data by{" "}
              <a className="link" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
                CoinGecko API
              </a>
              . Social data from X and TikTok via{" "}
              <a className="link" href="https://monid.ai" target="_blank" rel="noreferrer">
                Monid
              </a>
              . Daily labels anchored on Solana.
            </p>
            <p className="mt-1">Paper signals only. Lede places no trades, and nothing here is financial advice or a prediction.</p>
          </footer>
        </div>
        </LiveProvider>
      </body>
    </html>
  );
}
