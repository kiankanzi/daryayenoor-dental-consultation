import { normalizeMobile } from "@/lib/format";

// Sending the login code by SMS through sms.ir.
//
// Set in the hosting provider's environment variables, never in the repository:
//   SMSIR_API_KEY       the key from the sms.ir panel
//   SMSIR_TEMPLATE_ID   the number of the approved "verify" template
//   ADMIN_MOBILE        the mobile numbers of the clinic's admins, separated by commas: each one is
//                       always an admin, from the first time it asks for a code (also before SMS)
//   SMSIR_CODE_PARAM    the name of the template's code parameter (default: CODE)
//   SMSIR_URL           only for tests: another address to send to instead of sms.ir
//
// Until the first three are all set, the clinic runs in test mode: the code is shown on the login
// screen instead. Setting them starts the clinic's real data (see `startLive` in core.ts), with the
// ADMIN_MOBILE numbers as its admins.

const endpoint = () => process.env.SMSIR_URL || "https://api.sms.ir/v1/send/verify";

/**
 * The admins' numbers (ADMIN_MOBILE) as the clinic's rules read them, however they were typed. They
 * may be separated by commas, spaces or semicolons; anything that is not a mobile number is left out.
 */
export const ownerMobiles = (): string[] => [...new Set((process.env.ADMIN_MOBILE ?? "").split(/[\s,،;]+/).map((m) => normalizeMobile(m) ?? "").filter(Boolean))];

/** Whether a number (already read by the clinic's rules) is one of ADMIN_MOBILE's. */
export const isOwner = (mobile: string) => ownerMobiles().includes(mobile);

export const smsConfigured = () => Boolean(process.env.SMSIR_API_KEY && Number(process.env.SMSIR_TEMPLATE_ID) > 0 && ownerMobiles().length > 0);

/**
 * Some of the SMS settings are there and some are not: the clinic is still in test mode, probably not
 * on purpose. ADMIN_MOBILE on its own is not this: it is used before SMS too.
 */
export const smsIncomplete = () => !smsConfigured() && Boolean(process.env.SMSIR_API_KEY || process.env.SMSIR_TEMPLATE_ID);

/** Send a login code. Resolves to false when sms.ir did not accept it; the reason goes to the server log. */
export async function sendLoginCode(mobile: string, code: string): Promise<boolean> {
  try {
    const res = await fetch(endpoint(), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", "x-api-key": process.env.SMSIR_API_KEY ?? "" },
      body: JSON.stringify({ mobile, templateId: Number(process.env.SMSIR_TEMPLATE_ID), parameters: [{ name: process.env.SMSIR_CODE_PARAM || "CODE", value: code }] }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => null)) as { status?: number; message?: string } | null;
    if (res.ok && body?.status === 1) return true;
    // the code itself is never logged
    console.error(`[sms] sms.ir refused a login code: HTTP ${res.status}, status ${body?.status ?? "?"}, ${body?.message ?? "no message"}`);
    return false;
  } catch (e) {
    console.error(`[sms] sms.ir could not be reached: ${e instanceof Error ? e.message : e}`);
    return false;
  }
}
