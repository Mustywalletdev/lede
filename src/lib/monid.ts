// Monid free social API (provider "sft"). Runs take 2 to 3 minutes, so a run is
// started, then polled until it ends. The free tier allows 50 social calls an
// hour and 200 a day, so the collector budgets every call.

const BASE = "https://api.monid.ai/v1";
const TERMINAL = new Set(["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"]);

function headers() {
  const key = process.env.MONID_API_KEY;
  if (!key) throw new Error("MONID_API_KEY is not set");
  return { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json" };
}

export const hasMonid = () => Boolean(process.env.MONID_API_KEY);

type Run = { runId?: string; id?: string; status?: string; output?: unknown; error?: unknown };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function inspect(endpoint: string): Promise<unknown> {
  const res = await fetch(`${BASE}/inspect`, { method: "POST", headers: headers(), body: JSON.stringify({ provider: "sft", endpoint }) });
  return res.json();
}

// Runs we have already matched to a request, so two parallel searches on the
// same endpoint don't both claim one run.
const claimed = new Set<string>();

// The runs list doesn't echo the input, so a lost run is found by endpoint and
// start time: the oldest unclaimed run on that endpoint started after we sent it.
async function recentRun(endpoint: string, since: number): Promise<string | null> {
  const res = await fetch(`${BASE}/runs?limit=20`, { headers: headers() });
  if (!res.ok) return null;
  const body = (await res.json()) as { items?: (Run & { endpoint?: string; createdAt?: string })[] };
  const hit = (body.items ?? [])
    .filter((r) => r.endpoint === endpoint && r.runId && !claimed.has(r.runId) && r.createdAt && Date.parse(r.createdAt) >= since - 2000)
    .sort((a, b) => Date.parse(a.createdAt!) - Date.parse(b.createdAt!))[0];
  if (!hit?.runId) return null;
  claimed.add(hit.runId);
  return hit.runId;
}

export class NotFound extends Error {}

// Returns the run's output, or null when the provider found nothing (a 404
// inside the run means "no match", which costs no quota).
export async function run<T>(endpoint: string, input: Record<string, unknown>): Promise<T | null> {
  const started = Date.now();
  let runId: string | null = null;
  try {
    const res = await fetch(`${BASE}/run`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ provider: "sft", endpoint, input }),
      signal: AbortSignal.timeout(55_000),
    });
    const text = await res.text();
    if (res.status === 429) throw new Error("Monid quota reached (429). Try again after the hourly reset.");
    if (res.status === 404) return null; // no match, which costs no quota
    if (!res.ok && res.status !== 504) throw new Error(`Monid ${res.status} on ${endpoint}: ${text.slice(0, 200)}`);
    if (res.ok) {
      const body = JSON.parse(text) as Run;
      if (body.status && TERMINAL.has(body.status)) return finish<T>(body);
      runId = body.runId ?? body.id ?? null;
      if (runId) claimed.add(runId);
    }
  } catch (e) {
    if ((e as Error).name !== "TimeoutError" && (e as Error).name !== "AbortError") throw e;
  }
  // The POST can time out at the CDN while the run keeps going. Find it rather
  // than starting it again, which would spend quota twice.
  for (let i = 0; !runId && i < 6; i++) {
    await sleep(5000);
    runId = await recentRun(endpoint, started);
  }
  if (!runId) throw new Error(`Monid run for ${endpoint} could not be found`);
  const deadline = Date.now() + 8 * 60_000;
  while (Date.now() < deadline) {
    await sleep(10_000);
    const res = await fetch(`${BASE}/runs/${runId}`, { headers: headers() });
    if (!res.ok) continue;
    const body = (await res.json()) as Run;
    if (body.status && TERMINAL.has(body.status)) return finish<T>(body);
  }
  throw new Error(`Monid run ${runId} did not finish in 8 minutes`);
}

function finish<T>(r: Run): T | null {
  if (r.status === "COMPLETED") return r.output as T;
  const err = JSON.stringify(r.error ?? r.output ?? "");
  if (/404|not ?found|no (results|match)/i.test(err)) return null;
  throw new Error(`Monid run ${r.status}: ${err.slice(0, 200)}`);
}
