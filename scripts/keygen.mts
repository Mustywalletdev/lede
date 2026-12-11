// npm run keygen: make the wallet that signs Lede's daily memos and save it to
// .env.local. Prints only the public address.
import { readFile, writeFile } from "node:fs/promises";
import { createKeyPairSignerFromPrivateKeyBytes } from "@solana/kit";

const env = await readFile(".env.local", "utf8").catch(() => "");
if (/^LEDE_SECRET_KEY=.+/m.test(env)) {
  console.log("LEDE_SECRET_KEY is already set. Delete it first to make a new wallet.");
  process.exit(0);
}
const seed = crypto.getRandomValues(new Uint8Array(32));
const signer = await createKeyPairSignerFromPrivateKeyBytes(seed);
const { getAddressEncoder } = await import("@solana/kit");
const pub = getAddressEncoder().encode(signer.address);
const full = JSON.stringify([...seed, ...pub]);
const next = /^LEDE_SECRET_KEY=/m.test(env) ? env.replace(/^LEDE_SECRET_KEY=.*$/m, `LEDE_SECRET_KEY=${full}`) : env + `\nLEDE_SECRET_KEY=${full}\n`;
await writeFile(".env.local", next);
console.log(`ledger wallet: ${signer.address}`);
