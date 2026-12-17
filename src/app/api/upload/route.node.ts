import { CHUNK_BYTES, MAX_FILE_BYTES } from "@/lib/case-meta";
import { ApiError } from "@/lib/core";
import { run } from "@/server/rpc";
import { sameOrigin, sessionUserId } from "@/server/session";
import { getStore, hasStore } from "@/server/store";

// One piece of a file on its way in. The pieces wait under an upload id until an action
// (uploading a document, sending a message) takes them as one of the clinic's files; that action
// decides whether the person may add a file to that patient. Uploads nobody takes are swept away.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_PARTS = Math.ceil(MAX_FILE_BYTES / CHUNK_BYTES);
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  if (!hasStore()) return reply(503, { error: "این نسخه سرور ندارد." });
  if (!(await sameOrigin(request))) return reply(403, { error: "درخواست نامعتبر است." });
  try {
    const store = await getStore();
    const actorId = await sessionUserId();
    // only someone who is signed in, with an account that is still active
    const actor = actorId ? ((await run(actorId, "getCurrentUser", [])).result as { id: string; role: string } | null) : null;
    if (!actor) return reply(401, { error: "نشست شما پایان یافته است. دوباره وارد شوید." });

    const q = new URL(request.url).searchParams;
    const id = q.get("id") ?? "";
    const part = Number(q.get("part"));
    const parts = Number(q.get("parts"));
    const name = (q.get("name") ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(0, 200) || "file";
    const mime = /^[\w.+-]+\/[\w.+-]+$/.test(q.get("type") ?? "") ? (q.get("type") as string).toLowerCase() : "application/octet-stream";
    if (!/^[A-Za-z0-9-]{16,64}$/.test(id) || !Number.isInteger(part) || !Number.isInteger(parts) || part < 0 || part >= parts) return reply(400, { error: "درخواست نامعتبر است." });
    if (parts > MAX_PARTS) return reply(413, { error: `حجم «${name}» بیشتر از حد مجاز است.` });

    if (Number(request.headers.get("content-length") ?? 0) > CHUNK_BYTES) return reply(413, { error: "درخواست بیش از حد بزرگ است." });
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.byteLength === 0 || data.byteLength > CHUNK_BYTES) return reply(400, { error: `فایل «${name}» خالی یا بیش از حد بزرگ است.` });

    // a patient sends a handful of photos; staff may be filing documents all day
    const allowed = actor.role === "patient" ? 30 : 600;
    if ((await store.hit(`upload:${actor.id}`, 3600)) > allowed) return reply(429, { error: "تعداد فایل‌های فرستاده‌شده بیش از حد مجاز است. حدود یک ساعت دیگر دوباره تلاش کنید." });

    if (!(await store.putChunk(id, part, data, { ownerId: actor.id, name, mime }))) return reply(409, { error: "بارگذاری فایل انجام نشد. دوباره تلاش کنید." });
    if (part === 0) await store.sweepUploads().catch(() => {});
    return reply(200, { ok: true });
  } catch (e) {
    if (e instanceof ApiError) return reply(400, { error: e.message });
    console.error("[upload] failed:", e);
    return reply(500, { error: "بارگذاری فایل انجام نشد. دوباره تلاش کنید." });
  }
}
