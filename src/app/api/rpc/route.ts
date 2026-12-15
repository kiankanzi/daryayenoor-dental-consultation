import { handle } from "@/server/rpc";
import { sameOrigin } from "@/server/session";
import { hasStore } from "@/server/store";
import { inRequest } from "@/server/scope";

// Every action of the app arrives here as { fn, args } and is run as the signed-in person.
// The answer is { result } or, when the clinic's rules refuse the action, { error } with the
// message to show. Other statuses mean the request itself was wrong (400, 403) or the server failed (500).
//
// A page that asks several things at once sends them together as { calls: [{ fn, args }, …] } and
// gets { results: [ … ] } back in the same order, each as it would have come alone: one request
// instead of several, which on a host that starts a function per request is most of the wait.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Actions that change who is signed in come alone: the session they set is the one the next request carries. */
const SOLO = new Set(["requestOtp", "verifyOtp", "logout", "resetDemo"]);
const MAX_CALLS = 16;

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  return inRequest(() => answer(request));
}

async function answer(request: Request) {
  if (!hasStore()) return reply(503, { error: "این نسخه سرور ندارد." });
  if (!(await sameOrigin(request))) return reply(403, { error: "درخواست نامعتبر است." });
  if (Number(request.headers.get("content-length") ?? 0) > 400_000) return reply(413, { error: "درخواست بیش از حد بزرگ است." });
  const text = await request.text().catch(() => "");
  if (text.length > 200_000) return reply(413, { error: "درخواست بیش از حد بزرگ است." });
  let body: { fn?: unknown; args?: unknown; calls?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    // answered below
  }
  if (!body || typeof body !== "object") return reply(400, { error: "درخواست نامعتبر است." });
  if (Array.isArray(body.calls)) {
    if (body.calls.length === 0 || body.calls.length > MAX_CALLS) return reply(400, { error: "درخواست نامعتبر است." });
    const results: unknown[] = [];
    let v = 0;
    // one after another, in the order the page made them
    for (const call of body.calls as { fn?: unknown; args?: unknown }[]) {
      if (!call || typeof call !== "object" || SOLO.has(String(call.fn))) {
        results.push({ error: "درخواست نامعتبر است.", status: 400 });
        continue;
      }
      const done = await handle(call.fn, call.args ?? []);
      const answer = done.body as { v?: number };
      if (typeof answer.v === "number") v = Math.max(v, answer.v);
      results.push(done.status === 200 ? done.body : { ...done.body, status: done.status });
    }
    return reply(200, { results, v });
  }
  const done = await handle(body.fn, body.args ?? []);
  return reply(done.status, done.body);
}
