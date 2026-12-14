import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Store, Upload } from "./store";

// The clinic's data in a folder: for running on your own machine and for the tests, where setting
// up a database would only be in the way. One server process at a time; not for a deployment.
//
//   state.json       { version, data }  — read afresh on every call, so a test can edit it
//   sessions.json    who is signed in
//   uploads/<id>/    meta.json and the file's pieces (0, 1, 2, …)

export function openFolder(dir: string): Store {
  const uploads = join(dir, "uploads");
  mkdirSync(uploads, { recursive: true });
  const stateFile = join(dir, "state.json");
  const sessionsFile = join(dir, "sessions.json");
  const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "");

  const readJson = <T>(file: string, otherwise: T): T => {
    try {
      return JSON.parse(readFileSync(file, "utf8")) as T;
    } catch {
      return otherwise;
    }
  };
  // written beside the file and moved into place, so a reader never sees half a file
  const writeJson = (file: string, value: unknown) => {
    writeFileSync(`${file}.tmp`, JSON.stringify(value));
    renameSync(`${file}.tmp`, file);
  };
  const state = () => readJson<{ version: number; data: string }>(stateFile, { version: 0, data: "" });
  const sessions = () => readJson<Record<string, { userId: string; expiresAt: number }>>(sessionsFile, {});
  const rates = new Map<string, { count: number; resetsAt: number }>();
  type Meta = { ownerId: string; name: string; mime: string; fileId: string | null; createdAt: number };
  const metaOf = (uploadId: string) => readJson<Meta | null>(join(uploads, safe(uploadId), "meta.json"), null);
  const pieces = (uploadId: string) => (existsSync(join(uploads, safe(uploadId))) ? readdirSync(join(uploads, safe(uploadId))).filter((f) => /^\d+$/.test(f)) : []);
  const uploadOfFile = (fileId: string) => readdirSync(uploads).find((id) => metaOf(id)?.fileId === fileId);

  return {
    kind: "folder",

    async loadDoc(haveVersion) {
      const s = state();
      return { version: s.version, json: s.version === haveVersion ? null : s.data };
    },
    async saveDoc(json, expectedVersion) {
      if (state().version !== expectedVersion) return false;
      writeJson(stateFile, { version: expectedVersion + 1, data: json });
      return true;
    },
    async version() {
      return state().version;
    },

    async createSession(tokenHash, userId, expiresAt) {
      const all = sessions();
      for (const [k, v] of Object.entries(all)) if (v.expiresAt < Date.now()) delete all[k];
      all[tokenHash] = { userId, expiresAt: expiresAt.getTime() };
      writeJson(sessionsFile, all);
    },
    async sessionUser(tokenHash) {
      const s = sessions()[tokenHash];
      return s && s.expiresAt > Date.now() ? s.userId : null;
    },
    async deleteSession(tokenHash) {
      const all = sessions();
      delete all[tokenHash];
      writeJson(sessionsFile, all);
    },

    async hit(key, windowSeconds) {
      const now = Date.now();
      const r = rates.get(key);
      const next = r && r.resetsAt > now ? { count: r.count + 1, resetsAt: r.resetsAt } : { count: 1, resetsAt: now + windowSeconds * 1000 };
      rates.set(key, next);
      return next.count;
    },

    async putChunk(uploadId, part, data, meta) {
      const folder = join(uploads, safe(uploadId));
      const existing = metaOf(uploadId);
      if (existing && (existing.ownerId !== meta.ownerId || existing.fileId)) return false;
      mkdirSync(folder, { recursive: true });
      if (!existing) writeJson(join(folder, "meta.json"), { ...meta, fileId: null, createdAt: Date.now() } satisfies Meta);
      writeFileSync(join(folder, String(Math.trunc(part))), data);
      return true;
    },
    async getUpload(uploadId) {
      const meta = metaOf(uploadId);
      if (!meta) return null;
      const parts = pieces(uploadId);
      const size = parts.reduce((sum, f) => sum + statSync(join(uploads, safe(uploadId), f)).size, 0);
      return { ownerId: meta.ownerId, name: meta.name, mime: meta.mime, fileId: meta.fileId, size, parts: parts.length } satisfies Upload;
    },
    async claimUpload(uploadId, fileId, from) {
      const meta = metaOf(uploadId);
      if (!meta || meta.fileId !== from) return false;
      writeJson(join(uploads, safe(uploadId), "meta.json"), { ...meta, fileId });
      return true;
    },
    async fileParts(fileId) {
      const id = uploadOfFile(fileId);
      return id ? pieces(id).length : 0;
    },
    async fileChunk(fileId, part) {
      const id = uploadOfFile(fileId);
      const file = id && join(uploads, id, String(Math.trunc(part)));
      // (the comments tell the build that this path is the data folder, not part of the app's own files)
      return file && existsSync(/*turbopackIgnore: true*/ file) ? new Uint8Array(readFileSync(/*turbopackIgnore: true*/ file)) : null;
    },
    async deleteFile(fileId) {
      const id = uploadOfFile(fileId);
      if (id) rmSync(join(uploads, id), { recursive: true, force: true });
    },
    async sweepUploads() {
      for (const id of readdirSync(uploads)) {
        const meta = metaOf(id);
        if (meta && !meta.fileId && meta.createdAt < Date.now() - 3_600_000) rmSync(join(uploads, id), { recursive: true, force: true });
      }
    },

    async clearFilesAndSessions() {
      rmSync(uploads, { recursive: true, force: true });
      mkdirSync(uploads, { recursive: true });
      writeJson(sessionsFile, {});
      rates.clear();
    },
  };
}
