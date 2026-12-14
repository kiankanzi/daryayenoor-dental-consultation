import { ApiError, type MediaFile } from "@/lib/core";
import { run } from "@/server/rpc";
import { sessionUserId } from "@/server/session";
import { getStore, hasStore } from "@/server/store";

// One piece of a stored file, for someone who may read that patient's record.
//
// The contents always leave as a plain download ("octet-stream", "attachment"), whatever the file
// claims to be: a browser must never run an uploaded file as a page of the clinic's own site. The
// page that asked puts the pieces together and decides how to show them.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  if (!hasStore()) return reply(503, { error: "این نسخه سرور ندارد." });
  try {
    const q = new URL(request.url).searchParams;
    const id = q.get("id") ?? "";
    const part = Number(q.get("part") ?? 0);
    if (!id || id.length > 64 || !Number.isInteger(part) || part < 0) return reply(400, { error: "درخواست نامعتبر است." });
    // the same check as every other look into a patient's record
    const meta = (await run(await sessionUserId(), "getFileMeta", [id])).result as MediaFile | null;
    if (!meta) return reply(404, { error: "این فایل پیدا نشد." });
    const store = await getStore();
    const [parts, data] = await Promise.all([store.fileParts(id), store.fileChunk(id, part)]);
    if (!data) return reply(404, { error: "این فایل پیدا نشد." });
    return new Response(Buffer.from(data), {
      headers: {
        "content-type": "application/octet-stream",
        "content-disposition": "attachment",
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-store",
        "x-parts": String(parts),
        "x-file-type": /^[\w.+-]+\/[\w.+-]+$/.test(meta.mime) ? meta.mime : "application/octet-stream",
      },
    });
  } catch (e) {
    if (e instanceof ApiError) return reply(403, { error: e.message });
    console.error("[file] failed:", e);
    return reply(500, { error: "دریافت فایل انجام نشد." });
  }
}
