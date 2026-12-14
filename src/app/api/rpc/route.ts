import { handle } from "@/server/rpc";
import { sameOrigin } from "@/server/session";
import { hasStore } from "@/server/store";

// Every action of the app arrives here as { fn, args } and is run as the signed-in person.
// The answer is { result } or, when the clinic's rules refuse the action, { error } with the
// message to show. Other statuses mean the request itself was wrong (400, 403) or the server failed (500).
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  if (!hasStore()) return reply(503, { error: "این نسخه سرور ندارد." });
  if (!(await sameOrigin(request))) return reply(403, { error: "درخواست نامعتبر است." });
  if (Number(request.headers.get("content-length") ?? 0) > 400_000) return reply(413, { error: "درخواست بیش از حد بزرگ است." });
  const text = await request.text().catch(() => "");
  if (text.length > 200_000) return reply(413, { error: "درخواست بیش از حد بزرگ است." });
  let body: { fn?: unknown; args?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    // answered below
  }
  if (!body || typeof body !== "object") return reply(400, { error: "درخواست نامعتبر است." });
  const done = await handle(body.fn, body.args ?? []);
  return reply(done.status, done.body);
}
