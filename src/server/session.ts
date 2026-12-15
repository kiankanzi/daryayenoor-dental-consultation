import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { smsConfigured } from "./sms";
import { getStore } from "./store";
import { requestScope } from "./scope";

// Who is asking. Signing in puts a random token in a cookie the page's scripts cannot read; the
// server keeps only the token's hash, so reading the database does not let anyone sign in.

const COOKIE = "clinic_session";
const DAYS = 30;
// A session started while login codes were shown on the screen (when anyone could sign in as
// anyone) never counts once codes go out by SMS, and the other way round: the two kinds are stored
// under different fingerprints, and no cookie value can turn one into the other.
const hash = (token: string) => createHash("sha256").update(`${smsConfigured() ? "sms" : "test"}:${token}`).digest("hex");
/** What this server hands out as a token, and nothing else. */
const wellFormed = (token: string | undefined): token is string => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);

/** The id of the signed-in person, or null. */
export async function sessionUserId(): Promise<string | null> {
  // asked once per request: every call of a batch belongs to the same person
  const scope = requestScope();
  if (scope?.session) return scope.session;
  const found = (async () => {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!wellFormed(token)) return null;
    return (await getStore()).sessionUser(hash(token));
  })();
  if (scope) scope.session = found;
  return found;
}

export async function startSession(userId: string): Promise<void> {
  const scope = requestScope();
  if (scope) scope.session = Promise.resolve(userId);
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86_400_000);
  await (await getStore()).createSession(hash(token), userId, expires);
  // over plain http (only ever a developer's own machine) a "secure" cookie would not be kept
  const https = ((await headers()).get("x-forwarded-proto") ?? "http").split(",")[0].trim() === "https";
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: https, sameSite: "lax", path: "/", expires });
}

export async function endSession(): Promise<void> {
  const scope = requestScope();
  if (scope) scope.session = Promise.resolve(null);
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (wellFormed(token)) await (await getStore()).deleteSession(hash(token));
  jar.delete(COOKIE);
}

/** The address the request came from, for the limits on login codes. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

/**
 * A request that changes something must come from the clinic's own pages. Browsers say where a
 * request comes from; one that names another site is refused.
 */
export async function sameOrigin(request: Request): Promise<boolean> {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
