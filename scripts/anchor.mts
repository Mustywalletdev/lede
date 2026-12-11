// npm run anchor: hash today's edition and write the hash to Solana with the
// Memo program. Once anchored, an edition is never rewritten.
// Usage: npm run anchor [-- --date=YYYY-MM-DD]
import {
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getBase58Encoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { getAddMemoInstruction } from "@solana-program/memo";
import { editionHash, memoFor } from "../src/lib/proof";
import { anchorsFile, editionDates, editionOf, writeJson } from "../src/lib/store";

// Usage: npm run anchor              newest edition
//        npm run anchor -- --all     every edition not yet on this cluster
//                                    (used when moving from devnet to mainnet)
const cluster = process.env.SOLANA_CLUSTER || "devnet";
const anchors = await anchorsFile();
const done = new Set(anchors.filter((a) => a.cluster === cluster).map((a) => a.date));
const arg = process.argv.find((a) => a.startsWith("--date="))?.split("=")[1];
const all = await editionDates();
const dates = (process.argv.includes("--all") ? all : [arg ?? all.at(-1)]).filter((d): d is string => !!d && !done.has(d));
if (dates.length === 0) {
  console.log(`nothing to anchor on ${cluster}`);
  process.exit(0);
}

const raw = process.env.LEDE_SECRET_KEY;
if (!raw) throw new Error("LEDE_SECRET_KEY is not set");
const bytes = raw.trim().startsWith("[") ? new Uint8Array(JSON.parse(raw)) : new Uint8Array(getBase58Encoder().encode(raw.trim()));
const signer = await createKeyPairSignerFromBytes(bytes);
const rpc = createSolanaRpc(process.env.SOLANA_RPC_URL || `https://api.${cluster}.solana.com`);

for (const date of dates) {
const edition = await editionOf(date);
if (!edition) throw new Error(`No edition for ${date}`);
const hash = await editionHash(edition);
const memo = memoFor(edition, hash);
const { value: blockhash } = await rpc.getLatestBlockhash().send();
const msg = pipe(
  createTransactionMessage({ version: 0 }),
  (m) => setTransactionMessageFeePayerSigner(signer, m),
  (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
  (m) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo }), m),
);
const signed = await signTransactionMessageWithSigners(msg);
await rpc.sendTransaction(getBase64EncodedWireTransaction(signed), { encoding: "base64" }).send();
const sig = getSignatureFromTransaction(signed);

for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 750));
  const { value } = await rpc.getSignatureStatuses([sig]).send();
  if (value[0]?.err) throw new Error("Solana rejected the memo");
  if (value[0]?.confirmationStatus === "confirmed" || value[0]?.confirmationStatus === "finalized") break;
}

anchors.push({ date, hash, sig, cluster, at: new Date().toISOString() });
await writeJson("anchors.json", anchors);
console.log(`anchored ${date} on ${cluster}: ${memo}`);
console.log(`tx ${sig}`);
}
