// Decides whether a post is about a given token.
import type { Mention, Token } from "./types";

// Tickers that are ordinary words or too short: they only count with a $ or
// the contract address, never as a bare word.
const COMMON = new Set([
  "AI", "AN", "AND", "ARE", "BE", "BIG", "BUY", "CAT", "DOG", "FUN", "FUNNY", "GO", "GOLD", "HOLD", "HOPE", "IT",
  "JOB", "LOVE", "MOON", "NEW", "NOW", "ONE", "PUMP", "RUN", "SELL", "SI", "THE", "TWO", "UP", "US", "WE", "WIN",
  "YES", "NO", "ME", "MY", "OK", "GM", "WAGMI", "BULL", "BEAR", "SEND", "CASH", "PAY", "TRUMP", "VINE",
  "USELESS", "PUNCH", "RUMORS", "STONK", "CAT", "FARM", "GAME", "BASED", "CHILL", "WORK", "MONEY",
]);
const CRYPTO = /\b(solana|sol|memecoin|meme coin|token|coin|crypto|pump\.?fun|raydium|jupiter|dex|ca|contract|airdrop|degen|altcoin|chart|mcap|market cap)\b/i;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type MatchResult = Mention["matchedBy"] | null;

// Template scam videos ("Solana X Staking: 2254% APY", "claim free tokens")
// repeat by the dozen and would swamp the count.
const SPAM = /\d{3,}\s*%\s*(apy|apr)|\d{3,}%\s*(really|explained|results)|staking (guide|tutorial|journey|results)|claim (your )?free|claim \$?[0-9][0-9,]*|free \$?\w+ tokens|airdrop link|link in (pinned|bio)|giveaway|drainer/i;
export const isSpam = (text: string) => SPAM.test(text);

export function matchToken(text: string, t: Token): MatchResult {
  if (!text) return null;
  if (text.includes(t.address)) return "address";
  const sym = t.symbol.trim();
  if (sym && new RegExp(`\\$${esc(sym)}\\b`, "i").test(text)) return "cashtag";
  const strict = COMMON.has(sym.toUpperCase()) || sym.length <= 2;
  if (!CRYPTO.test(text)) return null;
  const name = t.name.trim();
  // The full name ("Useless Coin", "Catecoin") is distinctive enough with crypto context.
  if (name.length >= 4 && name.toUpperCase() !== sym.toUpperCase() && !COMMON.has(name.toUpperCase()) && new RegExp(`\\b${esc(name)}\\b`, "i").test(text)) return "name";
  // A bare ticker counts written in capitals ("WIF") or exactly as listed ("mihao"),
  // so the everyday word in a sentence doesn't.
  if (!strict && (new RegExp(`\\b${esc(sym.toUpperCase())}\\b`).test(text) || new RegExp(`\\b${esc(sym)}\\b`).test(text))) return "name";
  return null;
}

// Search terms per token. Search engines drop the $, so a ticker gets a crypto
// word next to it instead. matchToken still decides what counts.
export function queries(t: Token): { tiktok: string; youtube: string; reddit: string } {
  const sym = t.symbol.trim();
  return { tiktok: `${sym} crypto`, youtube: `${sym} solana`, reddit: sym };
}
