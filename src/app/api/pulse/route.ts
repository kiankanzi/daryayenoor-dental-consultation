import { sessionUserId } from "@/server/session";
import { getStore, hasStore } from "@/server/store";
import { sweepSoon } from "@/server/rpc";

// A page asks this every few seconds: has the clinic's data changed, and am I still signed in?
// It answers with the data's version number and the id of the signed-in person, nothing else.
export const dynamic = "force-dynamic";

export async function GET() {
  if (!hasStore()) return Response.json({ error: "این نسخه سرور ندارد." }, { status: 503 });
  try {
    const [v, u] = await Promise.all([(await getStore()).version(), sessionUserId()]);
    // pages ask this every few seconds: a good moment to look for what time has made due
    sweepSoon();
    return Response.json({ v, u }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("[pulse] failed:", e);
    return Response.json({ error: "خطایی در سرور رخ داد." }, { status: 500 });
  }
}
