import { deployment } from "@/server/rpc";
import { hasStore } from "@/server/store";

// Tells the pages what kind of deployment this is: a clinic with a server behind it, or the
// browser-only demo (no database connected yet); and whether login codes are shown on the screen.
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "cache-control": "no-store" };
  if (!hasStore()) return Response.json({ server: false, codeOnScreen: true, smsIncomplete: false }, { headers });
  try {
    return Response.json({ server: true, ...(await deployment()) }, { headers });
  } catch (e) {
    console.error("[mode] failed:", e);
    return Response.json({ error: "خطایی در سرور رخ داد." }, { status: 500, headers });
  }
}
