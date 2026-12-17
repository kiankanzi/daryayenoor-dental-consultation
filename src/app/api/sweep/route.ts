import { sweepSoon } from "@/server/rpc";
import { hasStore } from "@/server/store";
import { inRequest } from "@/server/scope";

// Asks the server to do what time has made due (today: telling a patient, with an apology, that no
// account manager has taken them on within 30 minutes), and to send any text messages waiting.
// The server already does this while people use the app; a host's scheduled job (cron) can call this
// address every minute so it also happens when nobody has the app open. Calling it more often changes nothing.
export const dynamic = "force-dynamic";

export async function GET() {
  if (!hasStore()) return Response.json({ error: "این نسخه سرور ندارد." }, { status: 503 });
  return inRequest(async () => {
    sweepSoon();
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  });
}
