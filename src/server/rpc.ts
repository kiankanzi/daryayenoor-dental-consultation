import { after } from "next/server";
import { requestScope } from "./scope";
import { AsyncLocalStorage } from "node:async_hooks";
import { ACTIONS, type ActionName } from "@/lib/actions";
import * as core from "@/lib/core";
import { normalizeMobile } from "@/lib/format";
import { clientIp, endSession, sessionUserId, startSession } from "./session";
import { isOwner, ownerMobiles, sendLoginCode, sendMessage, smsConfigured, smsIncomplete, templateFor } from "./sms";
import { SMS_TEMPLATES } from "@/lib/sms-templates";
import { getStore, type Store } from "./store";

// Runs one of the clinic's functions (core.ts) for a request.
//
// Each call reads the clinic's document, runs the function on it as the signed-in person, and
// saves the document if the function changed it. If someone else saved in between, the call is
// run again on the newer document, so no change is lost and none is applied to stale data.

interface Call {
  db: Partial<core.Db> | null;
  changed: boolean;
  /** work that must wait until the change is safely stored, such as removing a file's contents */
  afterSave: (() => Promise<unknown>)[];
  /** uploads this request has turned into files: upload id → file id. Kept across a repeated run. */
  claims: Map<string, string>;
}

const calls = new AsyncLocalStorage<Call>();
const current = (): Call => {
  const call = calls.getStore();
  if (!call) throw new Error("The clinic's data was touched outside a request.");
  return call;
};

/** A finished upload standing in for a browser's File. Only this file makes them (see `fileFor`). */
type Uploaded = core.FileLike & { uploadId: string };
const issued = new WeakSet<object>();

core.setBacking({
  server: true,
  load: () => current().db,
  save(db) {
    const call = current();
    call.db = db;
    call.changed = true;
  },
  async putBlob(id, file) {
    // whatever a caller sends that merely looks like an upload is not one
    if (!issued.has(file)) throw new Error("A file reached the server without its upload.");
    const { uploadId } = file as Uploaded;
    // The contents are tied to the file before the file is recorded: if the server stops in
    // between, what is left is contents nobody can see, never a file without contents.
    const { claims } = current();
    if (!(await (await getStore()).claimUpload(uploadId, id, claims.get(uploadId) ?? null))) throw new Error("The upload was already used for another file.");
    claims.set(uploadId, id);
  },
  getBlob: async () => undefined,
  async deleteBlob(id) {
    current().afterSave.push(async () => (await getStore()).deleteFile(id));
  },
  async clearBlobs() {
    current().afterSave.push(async () => (await getStore()).clearFilesAndSessions());
  },
  async reset() {
    const call = current();
    call.db = core.emptyDb();
    call.changed = true;
    call.afterSave.push(async () => (await getStore()).clearFilesAndSessions());
  },
});

/* ---- the clinic's document ---- */

interface Doc {
  version: number;
  /** empty only before anything was ever stored */
  json: string;
  /** login codes go out by SMS: this is the clinic's real data */
  live: boolean;
}

// The document as this server process last saw it. Reading it again costs one small query when
// nothing has changed. The remembered copy only ever moves to a newer version.
const seen = globalThis as unknown as { __clinicDoc?: Doc };

function remember(doc: Doc): Doc {
  if (!seen.__clinicDoc || doc.version > seen.__clinicDoc.version) seen.__clinicDoc = doc;
  return doc;
}

/**
 * The clinic's document. Within one request it is read from the database once: the calls of a batch
 * answer from the same reading, and a change that finds it out of date reads it again (`fresh`).
 */
async function readDoc(store: Store, fresh = false): Promise<Doc> {
  const scope = requestScope();
  if (!fresh && scope?.doc) return scope.doc as Doc;
  const doc = await readStored(store);
  if (scope) scope.doc = doc;
  return doc;
}

async function readStored(store: Store): Promise<Doc> {
  // Other requests may replace the remembered copy while this one waits for the database, so the
  // answer is read against the copy that was asked about, not against whatever is remembered by then.
  const have = seen.__clinicDoc;
  const got = await store.loadDoc(have?.version);
  if (got.json === null) {
    if (!have || have.version !== got.version) throw new Error("The store answered \"unchanged\" for a version that was not asked about.");
    return have;
  }
  // An empty document is only ever right before the first save. Anything else must stop here:
  // carrying on would start the clinic afresh over its own data.
  if (!got.json && got.version > 0) throw new Error(`The clinic's data is missing at version ${got.version}.`);
  return remember({ version: got.version, json: got.json, live: got.json ? (JSON.parse(got.json) as Partial<core.Db>).live === true : false });
}

type AnyFunction = (...args: never[]) => Promise<unknown>;
const MAX_TRIES = 40;

/** Run a core function as `actorId`. Returns its result, who is signed in afterwards, and the data's version. */
export async function run(actorId: string | null, name: keyof typeof core, args: unknown[]): Promise<{ result: unknown; actorId: string | null; version: number }> {
  const store = await getStore();
  const fn = core[name] as unknown as AnyFunction;
  const claims = new Map<string, string>();
  // an upload whose file was never recorded goes back to being nobody's, and is swept away later
  const release = async () => {
    for (const [uploadId, fileId] of claims) await store.claimUpload(uploadId, null, fileId).catch(() => {});
  };
  for (let attempt = 0; ; attempt++) {
    // a second try means someone else saved first: read what they saved
    const doc = await readDoc(store, attempt > 0);
    const stored = doc.json ? (JSON.parse(doc.json) as Partial<core.Db>) : null;
    const call: Call = { db: { ...(stored ?? {}), sessionUserId: actorId }, changed: false, afterSave: [], claims };
    let result: unknown;
    let failure: unknown;
    try {
      result = await calls.run(call, () => fn(...(args as never[])));
    } catch (e) {
      failure = e;
    }
    let version = doc.version;
    // a function may change something and then refuse (a wrong login code is counted, then refused)
    if (call.changed) {
      const json = JSON.stringify({ ...call.db, sessionUserId: null });
      if (json !== doc.json) {
        if (!(await store.saveDoc(json, doc.version))) {
          // Someone else saved first. When many people save at the same moment only one gets
          // through each round, so the others wait a random moment before trying again.
          if (attempt < MAX_TRIES - 1) {
            await new Promise((r) => setTimeout(r, Math.random() * Math.min(10 * (attempt + 1), 80)));
            continue;
          }
          await release();
          throw new Error(`The clinic's data kept changing; the call was given up after ${MAX_TRIES} tries.`);
        }
        version = doc.version + 1;
        const saved = { version, json, live: call.db?.live === true };
        remember(saved);
        const scope = requestScope();
        if (scope) scope.doc = saved;
      }
      for (const work of call.afterSave) await work().catch((e) => console.error("[rpc] clean-up after a change failed:", e));
      // text messages the change queued go out once the answer has been sent
      if (name !== "takeSms" && name !== "settleSms" && call.db?.sms?.some((m) => m.status === "waiting")) deliverSoon();
    }
    if (failure) {
      await release();
      throw failure;
    }
    return { result, actorId: call.changed ? (call.db?.sessionUserId ?? null) : actorId, version };
  }
}

/* ---- work that does not hold up the answer ---- */

/** Run work once the answer has gone out, or straight away where there is no answer to wait for. */
function later(work: () => Promise<unknown>) {
  const guarded = () => work().catch((e) => console.error("[rpc] work after the answer failed:", e));
  try {
    after(guarded);
  } catch {
    void guarded();
  }
}

/**
 * Send the text messages that are waiting, once this request has answered. Nothing is sent while
 * codes are shown on the screen: the messages stay listed, unsent, for the admin to read.
 */
function deliverSoon() {
  const scope = requestScope();
  if (!smsConfigured() || scope?.delivery) return;
  if (scope) scope.delivery = true;
  later(deliver);
}

/** A message is not sent long after what it tells of (after the SMS settings were missing for a while). */
const SMS_STALE_MS = 60 * 60_000;

async function deliver() {
  const taken = (await run(null, "takeSms", [])).result as core.SmsEntry[];
  if (taken.length === 0) return;
  const results: { id: string; status: "sent" | "failed" | "skipped"; note?: string }[] = [];
  for (const m of taken) {
    if (Date.now() - new Date(m.at).getTime() > SMS_STALE_MS) {
      results.push({ id: m.id, status: "skipped", note: "دیر شده بود و فرستاده نشد" });
      continue;
    }
    const sent = await sendMessage(m.kind, m.mobile, m.params);
    results.push(sent === true ? { id: m.id, status: "sent" } : { id: m.id, status: templateFor(m.kind) ? "failed" : "skipped", note: sent });
  }
  await run(null, "settleSms", [results]);
}

// Things that happen because time passes (a patient waiting longer than promised) are looked for
// now and then, when requests come in: at most once a minute in each server process.
const swept = globalThis as unknown as { __clinicSweptAt?: number };

/** Look for what time has made due, after this request has answered, unless that was done a moment ago. */
export function sweepSoon() {
  const every = Number(process.env.SWEEP_EVERY_SECONDS ?? 60) * 1000;
  if (Date.now() - (swept.__clinicSweptAt ?? 0) < every) return;
  swept.__clinicSweptAt = Date.now();
  later(async () => {
    const done = await run(null, "sweepDue", []);
    if (done.result && smsConfigured()) await deliver();
  });
}

/* ---- what kind of deployment this is, right now ---- */

/**
 * test    login codes are shown on the screen; anyone can be anyone; the data is for trying things out
 * live    codes go out by SMS; the data is the clinic's real data
 * closed  the data is real but SMS is not set up on this server: nobody signs in until it is
 */
type State = "test" | "live" | "closed";

async function state(store: Store): Promise<State> {
  const doc = await readDoc(store);
  if (!smsConfigured()) return doc.live ? "closed" : "test";
  // the first request after SMS is set up: test data is dropped and the owner becomes the admin
  if (!doc.live) await run(null, "startLive", [ownerMobiles()]);
  return "live";
}

/** For the pages: whether login codes are shown on the screen, and whether the SMS settings are half done. */
export async function deployment(): Promise<{ codeOnScreen: boolean; smsIncomplete: boolean }> {
  const doc = await readDoc(await getStore());
  return { codeOnScreen: !smsConfigured() && !doc.live, smsIncomplete: smsIncomplete() };
}

/* ---- limits ---- */

const HOUR = 3600;
const TOO_MANY = "تعداد درخواست‌ها بیش از حد مجاز است. حدود یک ساعت دیگر دوباره تلاش کنید.";

async function limit(store: Store, key: string, max: number, seconds = HOUR) {
  if ((await store.hit(key, seconds)) > max) throw new core.ApiError(TOO_MANY);
}

/** Nothing a page sends is longer or deeper than this; whatever is, did not come from a page. */
function plausible(value: unknown, depth = 0): boolean {
  if (typeof value === "string") return value.length <= 10_000;
  if (value === null || typeof value !== "object") return true;
  if (depth > 6) return false;
  if (Array.isArray(value)) return value.length <= 500 && value.every((v) => plausible(v, depth + 1));
  const keys = Object.keys(value);
  return keys.length <= 60 && keys.every((k) => k !== "__proto__" && k !== "constructor" && k !== "prototype" && plausible((value as Record<string, unknown>)[k], depth + 1));
}

/* ---- uploads named in the arguments ---- */

const UPLOAD_FAILED = "بارگذاری فایل کامل نشد. دوباره تلاش کنید.";

/** The file a caller means by { $upload: id }: their own finished upload, described by what actually arrived. */
async function fileFor(store: Store, ref: unknown, actorId: string | null): Promise<Uploaded> {
  const id = ref && typeof ref === "object" ? (ref as { $upload?: unknown }).$upload : undefined;
  if (typeof id !== "string" || !actorId) throw new core.ApiError(UPLOAD_FAILED);
  const upload = await store.getUpload(id);
  if (!upload || upload.ownerId !== actorId || upload.fileId) throw new core.ApiError(UPLOAD_FAILED);
  const file: Uploaded = { name: upload.name, type: upload.mime, size: upload.size, uploadId: id };
  issued.add(file);
  return file;
}

/* ---- one request ---- */

const ALLOWED = new Set<string>(ACTIONS);
const INVALID = "درخواست نامعتبر است.";
const FAILED = "خطایی در سرور رخ داد. چند لحظهٔ دیگر دوباره تلاش کنید.";
const CLOSED = "ورود در حال حاضر ممکن نیست: سرویس پیامک روی سرور تنظیم نشده است. با کلینیک تماس بگیرید.";
const isQuestion = (fn: string) => /^(get|list|count)/.test(fn);

export interface Reply {
  status: number;
  body: { result?: unknown; error?: string; v?: number };
}

export async function handle(name: unknown, rawArgs: unknown): Promise<Reply> {
  if (typeof name !== "string" || !ALLOWED.has(name) || !Array.isArray(rawArgs) || rawArgs.length > 6 || !plausible(rawArgs)) return { status: 400, body: { error: INVALID } };
  const fn = name as ActionName;
  try {
    const store = await getStore();
    const mode = await state(store);
    const actorId = await sessionUserId();
    // an argument left out arrives as null; the functions expect it to be absent
    const args = rawArgs.map((a) => (a === null ? undefined : a));

    if (fn === "requestOtp" || fn === "verifyOtp") {
      if (mode === "closed") throw new core.ApiError(CLOSED);
      // Once codes go out by SMS, each one costs money and lands on someone's phone: few per
      // number, and a ceiling per sender. (Many phones share one address on a mobile network, so
      // the ceiling per sender is generous.) A code itself allows five guesses.
      // the number as the clinic's rules will read it, however it was typed
      const mobile = fn === "requestOtp" && typeof args[0] === "string" ? normalizeMobile(args[0]) : null;
      if (mode === "live" && fn === "requestOtp") {
        await limit(store, `code:ip:${await clientIp()}`, 60);
        if (mobile) {
          await limit(store, `code:to:${mobile}`, 6);
          await limit(store, `code:day:${mobile}`, 15, 24 * HOUR);
        }
      }
      // the admins' numbers (ADMIN_MOBILE) always get in, as admins: with codes by SMS, and also
      // while codes are shown on the screen
      if (mobile && isOwner(mobile)) await run(null, "ensureOwner", [mobile]);
      if (mode === "live" && fn === "verifyOtp") await limit(store, `try:ip:${await clientIp()}`, 200);
    }
    sweepSoon();
    // the sample accounts and wiping the data exist only while codes are shown on the screen
    if (fn === "listDemoAccounts" && mode !== "test") return { status: 200, body: { result: [], v: await store.version() } };
    if (fn === "resetDemo" && mode !== "test") throw new core.ApiError("پاک کردن داده‌ها فقط در حالت آزمایشی ممکن است.");

    // every change is saved into the clinic's one document: nobody makes them faster than a person can
    if (actorId && !isQuestion(fn)) {
      await limit(store, `act:${actorId}`, 1500);
      if (fn === "sendMessage") await limit(store, `msg:${actorId}`, 120);
    }

    // a file is named only where a file belongs, and only by the person who uploaded it
    if (fn === "uploadFile") args[1] = await fileFor(store, args[1], actorId);
    if (fn === "sendMessage" && args[2] && typeof args[2] === "object" && !Array.isArray(args[2])) {
      const input = args[2] as { text?: unknown; file?: unknown };
      args[2] = { text: input.text, file: input.file == null ? null : await fileFor(store, input.file, actorId) };
    }

    const done = await run(actorId, fn, args);
    let result = done.result;

    // only the server knows its SMS settings (the clinic's rules have checked this is an admin)
    if (fn === "getSmsSetup") result = { live: smsConfigured(), templates: Object.fromEntries(Object.keys(SMS_TEMPLATES).map((k) => [k, templateFor(k as core.SmsKind) > 0])) };

    if (fn === "requestOtp" && mode === "live") {
      const sent = result as Awaited<ReturnType<typeof core.requestOtp>>;
      if (!(await sendLoginCode(sent.mobile, sent.demoCode))) {
        await run(null, "cancelOtp", [sent.mobile]);
        throw new core.ApiError("ارسال پیامک انجام نشد. چند لحظهٔ دیگر دوباره تلاش کنید.");
      }
      // the code travels by SMS only
      result = { ...sent, demoCode: "" };
    }

    // signing in, signing out, or signing in as someone else: the old session ends either way
    if (done.actorId !== actorId) {
      if (actorId) await endSession();
      if (done.actorId) await startSession(done.actorId);
    }
    return { status: 200, body: { result, v: done.version } };
  } catch (e) {
    // A refusal by the clinic's rules ("this time is taken") is an answer, not a failure of the
    // request: it goes back as { error } with the message to show.
    if (e instanceof core.ApiError) return { status: 200, body: { error: e.message } };
    console.error(`[rpc] ${fn} failed:`, e);
    return { status: 500, body: { error: FAILED } };
  }
}
