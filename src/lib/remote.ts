import { CHUNK_BYTES } from "./case-meta";
import { track } from "./activity";
import { ApiError } from "./shared";

// How a page reaches the clinic's server.
//
// Each call goes to /api/rpc as { fn, args } and comes back as { result } or { error }. The server
// knows who is asking from the session cookie; nothing here says who the caller is.
//
// Screens ask again every few seconds to stay current. So that this does not become a request per
// screen per tick, answers to questions (get…, list…, count…) are remembered for as long as the
// clinic's data has not changed: one small "pulse" request tells the page the data's version, and a
// question is only sent again once that version has moved or the answer has grown old.
//
// A page that nobody touches asks less and less often, and after an hour stops asking until someone
// uses it again. Hosts count every request (Vercel's free plan pauses the whole account past a
// million a month), and a database that is asked every few seconds never gets to sleep.

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const OFFLINE = "ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.";

export interface Mode {
  /** true: the clinic's server keeps the data. false: browser-only demo, each browser has its own. */
  server: boolean;
  /** login codes are shown on the screen instead of being sent by SMS */
  codeOnScreen: boolean;
  /** some of the server's SMS settings are filled in and some are missing */
  smsIncomplete: boolean;
}

let modePromise: Promise<Mode> | null = null;

/** A reply as it arrived: whether the server said OK, and its body if it was JSON. */
interface Reply {
  ok: boolean;
  body: unknown;
}
const readReply = (res: Response): Promise<Reply> => res.json().then((body: unknown) => ({ ok: res.ok, body }), () => ({ ok: res.ok, body: null }));

/**
 * The two questions every page asks first (what kind of deployment this is, and who is signed in)
 * are sent by a small script at the top of the page (EARLY_SCRIPT, in the root layout), while the
 * rest of the page is still loading. Each answer is used once, by the first one to ask.
 */
function early(key: "mode" | "me"): Promise<Reply> | undefined {
  if (typeof window === "undefined") return undefined;
  const sent = (window as { __clinicEarly?: Partial<Record<"mode" | "me", Promise<Reply>>> }).__clinicEarly;
  const reply = sent?.[key];
  if (sent) delete sent[key];
  return reply;
}

/**
 * Whether this deployment has a server behind it. Only a clear answer counts: if the question
 * cannot be asked, the call fails instead of quietly keeping someone's data in their own browser.
 */
export function getMode(): Promise<Mode> {
  if (typeof window === "undefined") return Promise.resolve({ server: false, codeOnScreen: true, smsIncomplete: false });
  modePromise ??= (early("mode") ?? fetch(`${BASE}/api/mode/`, { cache: "no-store" }).then(readReply))
    .then(({ ok, body }) => {
      const mode = ok ? (body as Partial<Mode> | null) : null;
      if (!mode || typeof mode.server !== "boolean") throw new ApiError(OFFLINE);
      return { server: mode.server, codeOnScreen: mode.codeOnScreen !== false, smsIncomplete: mode.smsIncomplete === true };
    })
    .catch((e) => {
      modePromise = null;
      throw e instanceof ApiError ? e : new ApiError(OFFLINE);
    });
  return modePromise;
}

/* ---- what is known of the server's data ---- */

/** Fired in this window when the clinic's data, or who is signed in, has changed on the server. */
export const DATA_CHANGED = "clinic-data-changed";

/**
 * The script at the top of every page that sends the first two questions straight away, before the
 * page's code has arrived: what kind of deployment this is, and then, only where there is a server,
 * who is signed in. Its answers are taken by getMode and the first getCurrentUser call.
 */
export const EARLY_SCRIPT = `(function(){try{var b=${JSON.stringify(BASE)},r=function(x){return x.json().then(function(d){return{ok:x.ok,body:d}},function(){return{ok:x.ok,body:null}})},e=window.__clinicEarly={};e.mode=fetch(b+"/api/mode/",{cache:"no-store"}).then(r);e.mode.catch(function(){});e.mode.then(function(m){if(!m.ok||!m.body||m.body.server!==true)return;e.me=fetch(b+"/api/rpc/",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:'{"fn":"getCurrentUser","args":[]}'}).then(r);e.me.catch(function(){})},function(){})}catch(_){}})();`;
const MINUTE = 60_000;

let lastUse = Date.now();
/** Screens that must stay current while nobody touches them: the call room, while someone waits in it. */
let awake = 0;
const hidden = () => typeof document !== "undefined" && document.visibilityState !== "visible";
const idleFor = () => (awake > 0 ? 0 : Date.now() - lastUse);

/** How often to ask whether anything changed; null: not until someone uses the page again. */
function pulseEvery(): number | null {
  const idle = idleFor();
  if (idle < 2 * MINUTE) return 5_000;
  if (idle < 10 * MINUTE) return 15_000;
  if (idle < 60 * MINUTE) return MINUTE;
  return null;
}

/** How long a remembered answer is trusted while the data's version has not moved. */
function answerMaxAge(): number {
  if (hidden()) return Infinity;
  const idle = idleFor();
  if (idle < 2 * MINUTE) return 30_000;
  if (idle < 10 * MINUTE) return MINUTE;
  if (idle < 60 * MINUTE) return 5 * MINUTE;
  return Infinity;
}

let version = -1;
let who: string | null | undefined;
const answers = new Map<string, { version: number; at: number; value: Promise<unknown> }>();
let pulseStarted = false;

/** Take in what a reply says about the data's version. Only the pulse may move it backwards. */
function learn(v: unknown, pulse?: { user: string | null }) {
  let changed = false;
  if (typeof v === "number" && (pulse ? v !== version : v > version)) {
    version = v;
    changed = true;
  }
  if (pulse && pulse.user !== who) {
    // someone else is signed in now (or nobody): nothing remembered is theirs
    if (who !== undefined) answers.clear();
    changed = who !== undefined || changed;
    who = pulse.user;
  }
  return changed;
}

let lastBeat = 0;
let nextBeat: number | undefined;

function beat() {
  window.clearTimeout(nextBeat);
  if (hidden()) return;
  lastBeat = Date.now();
  fetch(`${BASE}/api/pulse/`, { cache: "no-store", credentials: "same-origin" })
    .then((res) => (res.ok ? res.json() : null))
    .then((body: { v?: number; u?: string | null } | null) => {
      if (body && learn(body.v, { user: body.u ?? null })) window.dispatchEvent(new Event(DATA_CHANGED));
    })
    .catch(() => {});
  schedule();
}

function schedule() {
  window.clearTimeout(nextBeat);
  const every = pulseEvery();
  if (every === null || hidden()) return;
  nextBeat = window.setTimeout(beat, Math.max(0, lastBeat + every - Date.now()));
}

/** Someone touched the page (`back`: or brought it back to the front after it was hidden). */
function used(back = false) {
  const wasIdle = idleFor();
  lastUse = Date.now();
  if (wasIdle < 2 * MINUTE && !back) return;
  // a page that had slowed down, or was hidden, catches up at once: with what changed, and with
  // what the passing time changed
  if (Date.now() - lastBeat > 5_000) beat();
  else schedule();
  window.dispatchEvent(new Event(DATA_CHANGED));
}

function startPulse() {
  if (pulseStarted || typeof window === "undefined") return;
  pulseStarted = true;
  const touched = () => used();
  for (const kind of ["pointerdown", "pointermove", "keydown", "touchstart", "wheel", "scroll"]) document.addEventListener(kind, touched, { capture: true, passive: true });
  window.addEventListener("focus", touched);
  document.addEventListener("visibilitychange", () => (hidden() ? window.clearTimeout(nextBeat) : used(true)));
  // the page's own first questions have just told it the version
  lastBeat = Date.now();
  schedule();
}

/**
 * Keep this page asking every few seconds even while nobody touches it, until the returned function
 * is called. For screens where someone waits without touching anything: the call room.
 */
export function stayAwake(): () => void {
  awake++;
  if (pulseStarted && Date.now() - lastBeat > 5_000) beat();
  else if (pulseStarted) schedule();
  return () => {
    awake--;
    if (awake === 0) lastUse = Date.now();
  };
}

const isQuestion = (fn: string) => /^(get|list|count)/.test(fn);

async function postOne(fn: string, args: unknown[]): Promise<unknown> {
  let reply: Reply;
  try {
    reply = await fetch(`${BASE}/api/rpc/`, { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ fn, args }) }).then(readReply);
  } catch {
    throw new ApiError(OFFLINE);
  }
  return answerOf(reply);
}

function answerOf({ ok, body }: Reply): unknown {
  const b = body as { result?: unknown; error?: string; v?: number } | null;
  if (!b) throw new ApiError(OFFLINE);
  learn(b.v);
  if (!ok || b.error) throw new ApiError(b.error ?? OFFLINE);
  return b.result;
}

/* ---- several questions at once travel as one request ---- */

/** Actions that change who is signed in go alone; the server refuses them inside a batch. */
const SOLO = new Set(["requestOtp", "verifyOtp", "logout", "resetDemo"]);
const MAX_CALLS = 16;
let queue: { fn: string; args: unknown[]; resolve: (v: unknown) => void; reject: (e: unknown) => void }[] = [];
let flushing: ReturnType<typeof setTimeout> | null = null;

function post(fn: string, args: unknown[]): Promise<unknown> {
  if (SOLO.has(fn)) return postOne(fn, args);
  return new Promise((resolve, reject) => {
    queue.push({ fn, args, resolve, reject });
    // whatever else the page asks in this same moment joins the request
    flushing ??= setTimeout(flush, 0);
  });
}

async function flush() {
  flushing = null;
  const batch = queue.slice(0, MAX_CALLS);
  queue = queue.slice(MAX_CALLS);
  if (queue.length) flushing = setTimeout(flush, 0);
  if (batch.length === 1) {
    const [one] = batch;
    postOne(one.fn, one.args).then(one.resolve, one.reject);
    return;
  }
  const fail = (message: string) => batch.forEach((b) => b.reject(new ApiError(message)));
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/rpc/`, { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ calls: batch.map(({ fn, args }) => ({ fn, args })) }) });
  } catch {
    return fail(OFFLINE);
  }
  const body = (await res.json().catch(() => null)) as { results?: { result?: unknown; error?: string }[]; error?: string; v?: number } | null;
  if (!res.ok || !body || !Array.isArray(body.results)) return fail(body?.error ?? OFFLINE);
  learn(body.v);
  batch.forEach((b, i) => {
    const r = body.results![i];
    if (!r || r.error) b.reject(new ApiError(r?.error ?? OFFLINE));
    else b.resolve(r.result);
  });
}

/** Ask the server to run one of the clinic's functions as the signed-in person. */
export async function call<R>(fn: string, args: unknown[]): Promise<R> {
  startPulse();
  // an argument left out at the end is simply not sent
  while (args.length && args[args.length - 1] === undefined) args = args.slice(0, -1);
  if (!isQuestion(fn)) {
    // something is being changed: whatever was remembered may no longer be true
    answers.clear();
    try {
      return (await track(post(fn, args))) as R;
    } finally {
      answers.clear();
    }
  }
  const key = `${fn}:${JSON.stringify(args)}`;
  const known = answers.get(key);
  if (known && known.version === version && Date.now() - known.at < answerMaxAge()) return structuredClone(await known.value) as R;
  // a first answer is waited for, and the loading bar shows it; a refresh of an answer already on
  // the screen happens quietly. Who is signed in may already have been asked by the page's first script.
  const sent = fn === "getCurrentUser" && args.length === 0 ? early("me") : undefined;
  const ask = () => (sent ? sent.then(answerOf, () => Promise.reject(new ApiError(OFFLINE))) : post(fn, args));
  const asked = { version, at: Date.now(), value: known ? ask() : track(ask()) };
  answers.set(key, asked);
  try {
    const value = await asked.value;
    // the answer belongs to the version the server had when it gave it
    asked.version = version;
    return structuredClone(value) as R;
  } catch (e) {
    if (answers.get(key) === asked) answers.delete(key);
    throw e;
  }
}

/* ---- files ---- */


/** Send a file's contents to the server; the answer names the upload so a call can refer to it. */
export function upload(file: File): Promise<{ $upload: string }> {
  return track(sendFile(file));
}

async function sendFile(file: File): Promise<{ $upload: string }> {
  const id = crypto.randomUUID();
  const parts = Math.max(1, Math.ceil(file.size / CHUNK_BYTES));
  for (let part = 0; part < parts; part++) {
    const query = new URLSearchParams({ id, part: String(part), parts: String(parts), name: file.name, type: file.type });
    let res: Response;
    try {
      res = await fetch(`${BASE}/api/upload/?${query}`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/octet-stream" }, body: file.slice(part * CHUNK_BYTES, (part + 1) * CHUNK_BYTES) });
    } catch {
      throw new ApiError(OFFLINE);
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new ApiError(body?.error ?? "بارگذاری فایل انجام نشد. دوباره تلاش کنید.");
    }
  }
  return { $upload: id };
}

/** Fetch a stored file's contents, piece by piece. */
export function download(fileId: string): Promise<Blob | null> {
  return track(fetchFile(fileId));
}

async function fetchFile(fileId: string): Promise<Blob | null> {
  const pieces: ArrayBuffer[] = [];
  let parts = 1;
  let type = "application/octet-stream";
  for (let part = 0; part < parts; part++) {
    let res: Response;
    try {
      res = await fetch(`${BASE}/api/file/?${new URLSearchParams({ id: fileId, part: String(part) })}`, { credentials: "same-origin" });
    } catch {
      throw new ApiError(OFFLINE);
    }
    if (res.status === 404) return null;
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new ApiError(body?.error ?? "دریافت فایل انجام نشد.");
    }
    parts = Number(res.headers.get("x-parts")) || 1;
    type = res.headers.get("x-file-type") ?? type;
    pieces.push(await res.arrayBuffer());
  }
  return new Blob(pieces, { type });
}
