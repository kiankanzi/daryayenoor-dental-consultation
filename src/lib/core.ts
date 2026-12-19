import { STATE_BY_ID, type ToothMark, type Layer } from "./tooth-states";
import { SURFACES, areaTeeth, isArea, toothByFdi, whereText, type Surface } from "./teeth";
import type { CallType, FileKind, Severity } from "./case-meta";
import { BOOKING_DAYS_AHEAD, CALL_OPENS_MINUTES_BEFORE, REMINDER_MINUTES_BEFORE, FILE_KINDS, FILE_TYPES, LATE_WINDOW_MINUTES, MAX_FILE_BYTES, MAX_FILE_NOTE, MAX_FILE_TITLE, MAX_NAME_LENGTH, PATIENT_FILES_BYTES, SLOT_MINUTES } from "./case-meta";
import * as browserFiles from "./files";
import { ApiError, CONSULTANT_PROMISE_MINUTES, MAX_MESSAGE_LENGTH, MAX_SURVEY_COMMENT, OTP_LENGTH, OTP_RESEND_SECONDS, OTP_TTL_SECONDS, appointmentPhase, displayName, specialtiesOf, upcoming } from "./shared";

// the small helpers the pages use without the rest of this file
export * from "./shared";
import { ageFromBirthYear, clinicTime, clinicWeekday, currentJalaliYear, formatDateTime, formatDay, formatTime, formatToman, isoDay, normalizeMobile, toEn, toFa } from "./format";
import { ARCHES, CUSTOM_TREATMENT, TREATMENTS, TREATMENT_BY_ID, archOrder, type TreatmentOption, type Where } from "./treatments";

// The clinic's rules: who may do what, and what each action changes.
//
// The same code runs in two places. On the server (src/server) every call arrives through
// /api/rpc, runs here against the clinic's stored data as the signed-in person, and the checks
// below are what keeps people out of what is not theirs. In the browser-only demo, used when no
// database is configured, it runs against the browser's own storage. Where the data lives is the
// `Backing`; nothing else in this file knows which of the two it is.
//
// Pages do not import this file: they import `api.ts`, which sends each call to the right place.
//
// All times are moments (ISO, UTC). Working hours and calendar days are on the clinic's clock
// (see format.ts), not on the clock of whoever is looking.

export type Role = "patient" | "consultant" | "doctor" | "admin";
export type Gender = "female" | "male";

/** One stretch of working time on a weekday. A doctor's working hours are a list of these. */
export interface DayHours {
  /** weekday as a Date#getDay number (Saturday is 6) */
  day: number;
  /** HH:MM */
  from: string;
  to: string;
}

export interface User {
  id: string;
  mobile: string;
  role: Role;
  firstName?: string;
  lastName?: string;
  /** year of birth on the Jalali calendar; the only part of the birth date that is asked for */
  birthYear?: number;
  gender?: Gender;
  createdAt: string;
  profileCompletedAt?: string;
  /** the specialty of doctor the patient said they would like to talk to; unset when they were not sure */
  preferredSpecialty?: string;
  /** before December 2026 the patient chose a doctor by name; kept for those patients, read only for its specialty */
  preferredDoctorId?: string;
  /** when the patient entered the queue for an account manager */
  queuedAt?: string;
  /** the patient's account manager (the role is called "consultant" in the code) */
  consultantId?: string;
  claimedAt?: string;
  /** when the account manager confirmed having spoken to the patient; the patient's panel opens fully from then */
  contactedAt?: string;
  /** when the patient was told, by SMS and in the app, that no account manager had taken them on in time */
  lateNoticeAt?: string;
  /** when the patient finished or skipped the walkthrough of their panel shown at their first visit */
  tourSeenAt?: string;
  // doctors only
  specialty?: string;
  /** consultation fee in toman */
  fee?: number;
  hours?: DayHours[];
  /** set by an admin; the person can no longer log in */
  disabledAt?: string;
}

export interface ProfileInput {
  firstName: string;
  lastName: string;
  /** Jalali year */
  birthYear: number;
  gender: Gender;
  /** one of the active doctors' specialties; leave out when the patient is not sure */
  preferredSpecialty?: string;
}

/** One thing the patient complains of, as the account manager wrote it down. A case can hold several. */
export interface Problem {
  id: string;
  tags: string[];
  text: string;
  duration?: string;
  severity?: Severity;
  /** teeth that were pointed at */
  teeth: number[];
  /** whole areas that were named (ids from teeth.ts) */
  areas: string[];
  /** the patient cannot tell where it is */
  unsure: boolean;
}
export type ProblemInput = Omit<Problem, "id">;

/** One thing the doctor found, on teeth or on an area. */
export interface Finding {
  id: string;
  /** id from the tooth-state list */
  state: string;
  teeth: number[];
  areas: string[];
  note?: string;
  addedAt: string;
  /** set when a later version of the diagnosis no longer has it; kept so the chart's history stays true */
  removedAt?: string;
}
export type FindingInput = Pick<Finding, "state" | "teeth" | "areas" | "note"> & { id?: string };

/** The doctor's decision on a case after the visit. The priced treatment plan is a separate step. */
export interface Diagnosis {
  doctorId: string;
  summary: string;
  findings: Finding[];
  /** the doctor found no treatment needed: the consultation ended with this diagnosis */
  noPlan?: boolean;
  submittedAt: string;
  updatedAt: string;
}

export interface Goal {
  fullCheckup: boolean;
  text: string;
}

export interface Case {
  id: string;
  patientId: string;
  title: string;
  problems: Problem[];
  goal: Goal;
  /** the main doctor first, then any consulting doctors («پزشک مشاور») brought in later */
  doctorIds: string[];
  leadDoctorId?: string;
  diagnosis?: Diagnosis;
  createdAt: string;
  createdBy: string;
  closedAt?: string;
}

export interface Appointment {
  id: string;
  caseId: string;
  patientId: string;
  doctorId: string;
  /** ISO start time; every appointment lasts SLOT_MINUTES */
  start: string;
  type: CallType;
  status: "booked" | "cancelled" | "completed";
  fee: number;
  createdAt: string;
  createdBy: string;
  cancelledBy?: string;
  /** set by the doctor once the call has taken place */
  completedAt?: string;
  /** the doctor's summary of the call, shown to the patient */
  summary?: string;
  rescheduledAt?: string;
  rescheduledBy?: string;
  /** when the reminder before the call went out (or was found unneeded); cleared when the call is moved */
  remindedAt?: string;
  /** when each side first entered the call room */
  joined?: { patient?: string; doctor?: string };
}

/**
 * A doctor on a case asking a colleague for an opinion, in plain words. The colleague joins the
 * case as a consulting doctor at once, with the patient's whole file, and answers in plain words.
 */
export interface Referral {
  id: string;
  caseId: string;
  patientId: string;
  fromDoctorId: string;
  toDoctorId: string;
  note: string;
  createdAt: string;
  reply?: string;
  repliedAt?: string;
}

export interface PlanItem {
  id: string;
  /** id from the treatment list */
  treatment: string;
  /** shown name; the treatment's label unless the doctor wrote their own */
  title: string;
  /** the first tooth of `teeth` (items written before several teeth were possible have only this) */
  fdi?: number;
  /** every tooth the treatment is done on; for a bridge, its units in order along the arch */
  teeth?: number[];
  /** for a bridge: the teeth it replaces; the other teeth of the span carry it */
  pontics?: number[];
  /** for a treatment of a whole jaw */
  arches?: string[];
  /** for a treatment of parts of the mouth */
  areas?: string[];
  surfaces?: Surface[];
  /** the treatment's own choices, such as the material, by the option's id */
  options?: Record<string, string>;
  /** toman */
  price: number;
  status: "proposed" | "completed";
  note?: string;
  addedAt?: string;
  completedAt?: string;
}

/** The lead doctor's plan for a case. The patient sees it once it has been submitted. */
export interface TreatmentPlan {
  id: string;
  caseId: string;
  patientId: string;
  doctorId: string;
  summary: string;
  items: PlanItem[];
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
}

export interface MediaFile {
  id: string;
  patientId: string;
  caseId?: string;
  name: string;
  mime: string;
  size: number;
  kind: FileKind;
  /** the exact kind within `kind`: a panoramic x-ray, a lab result… (see FILE_TYPES) */
  type?: string;
  /** a name for the file other than its file name */
  title?: string;
  /** the day the picture was taken or the document written, as YYYY-MM-DD */
  takenOn?: string;
  /** teeth the file shows or is about */
  teeth?: number[];
  note?: string;
  uploadedAt: string;
  uploadedBy: string;
  uploadedById?: string;
}

/** What the person uploading says about a file. */
export interface FileDetails {
  kind: FileKind;
  /** the consultation the file belongs to; none when it is about the patient in general */
  caseId?: string;
  type?: string;
  title?: string;
  takenOn?: string;
  teeth?: number[];
  note?: string;
}

function checkedFileDetails(db: Db, patientId: string, d: unknown): Pick<MediaFile, "kind" | "caseId" | "type" | "title" | "takenOn" | "teeth" | "note"> {
  const given = (d && typeof d === "object" ? d : { kind: d }) as Partial<Record<keyof FileDetails, unknown>>;
  const kind = FILE_KINDS.find(([id]) => id === given.kind)?.[0];
  if (!kind) throw new ApiError("نوع فایل را انتخاب کنید.");
  const caseId = typeof given.caseId === "string" && given.caseId ? given.caseId : undefined;
  if (caseId && !db.cases.some((c) => c.id === caseId && c.patientId === patientId)) throw new ApiError("مشاورهٔ انتخاب‌شده از این بیمار نیست.");
  const type = FILE_TYPES[kind].find(([id]) => id === given.type)?.[0];
  const text = (v: unknown, max: number, what: string) => {
    const t = typeof v === "string" ? v.trim() : "";
    if (t.length > max) throw new ApiError(`${what} را کوتاه‌تر بنویسید.`);
    return t || undefined;
  };
  let takenOn: string | undefined;
  if (typeof given.takenOn === "string" && given.takenOn) {
    const at = /^\d{4}-\d{2}-\d{2}$/.test(given.takenOn) ? new Date(`${given.takenOn}T12:00:00Z`) : null;
    if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== given.takenOn || at.getTime() > Date.now() + 36 * 3600_000 || at.getUTCFullYear() < 1950) throw new ApiError("تاریخ تهیهٔ فایل درست نیست.");
    takenOn = given.takenOn;
  }
  const teeth = Array.isArray(given.teeth) ? [...new Set(given.teeth.filter((n): n is number => Number.isInteger(n)))] : [];
  if (teeth.some((f) => !toothByFdi(f)) || teeth.length > 32) throw new ApiError("شمارهٔ دندان درست نیست.");
  return { kind, caseId, type, title: text(given.title, MAX_FILE_TITLE, "عنوان"), takenOn, teeth: teeth.length ? teeth.sort((a, b) => a - b) : undefined, note: text(given.note, MAX_FILE_NOTE, "توضیح") };
}

/** Something that happened and that a person should know about. */
export interface Notice {
  id: string;
  userId: string;
  at: string;
  text: string;
  /** where reading it leads */
  href?: string;
  readAt?: string;
}

/** One message in a conversation between a patient and their account manager or one of their doctors. */
export interface Message {
  id: string;
  patientId: string;
  /** "consultant", or the id of the doctor the patient is talking to */
  peer: string;
  senderId: string;
  text: string;
  /** a file sent with the message; it is also kept in the patient's documents */
  fileId?: string;
  at: string;
}

export interface ChatMessage extends Message {
  sender: string;
  senderRole: Role;
  mine: boolean;
  fromPatient: boolean;
  /** null when the file has since been removed from the patient's documents */
  file?: MediaFile | null;
}

export interface Thread {
  /** `${patientId}:${peer}` */
  key: string;
  patientId: string;
  peer: string;
  kind: "consultant" | "doctor";
  title: string;
  subtitle: string;
  /** the other side, for someone who takes part; empty for someone who only reads */
  counterpartId?: string;
  /** takes part in the conversation, as opposed to only being allowed to read it */
  participant: boolean;
  canWrite: boolean;
  /** why writing is not possible, when it is not */
  closed?: string;
  /** something the person should know before writing: for example, that nobody has been assigned yet */
  notice?: string;
  /** who else can read the conversation */
  visibleTo: string;
  last?: { text: string; at: string; mine: boolean };
  unread: number;
}

export interface Payment {
  id: string;
  patientId: string;
  caseId?: string;
  /** toman */
  amount: number;
  description: string;
  method: string;
  paidAt: string;
  recordedBy: string;
}

/** One line of the record of who did what. */
export interface Activity {
  id: string;
  at: string;
  actorId: string;
  actor: string;
  role: Role;
  text: string;
  patientId?: string;
  /** lines that are not for everyone who may read the patient's record: money, and a plan still being written */
  kind?: "payment" | "plan-draft";
  /** the patient's name, filled in when the list is read */
  patient?: string;
}

/** A treatment as the clinic offers it: the built-in list plus the clinic's own additions, with prices. */
export interface CatalogItem {
  id: string;
  label: string;
  /** how it is drawn on the tooth chart, if at all */
  state?: string;
  /** a tooth must be named */
  tooth: boolean;
  /** what the treatment is done on: see treatments.ts */
  where: Where;
  surfaces?: boolean;
  options?: TreatmentOption[];
  /** the usual price is per tooth or unit */
  perUnit?: boolean;
  /** usual price in toman; unset until an admin enters it */
  price?: number;
  /** offered to doctors when they write a plan */
  active: boolean;
  /** added by the clinic, so it can be removed */
  custom: boolean;
}

/** Contact details shown to patients on the login page. Empty until an admin fills them in. */
export interface ClinicInfo {
  phone: string;
  address: string;
  licence: string;
  hours: string;
  /** whether calls may be booked as video calls; off (voice calls only) until the admin turns it on */
  videoCalls?: boolean;
}

const MAX_ATTEMPTS = 5;

export interface Db {
  users: User[];
  sessionUserId: string | null;
  /** login codes waiting to be entered, by mobile number */
  otps: Record<string, { code: string; expiresAt: number; sentAt: number; attempts: number }>;
  cases: Case[];
  appointments: Appointment[];
  files: MediaFile[];
  payments: Payment[];
  referrals: Referral[];
  plans: TreatmentPlan[];
  log: Activity[];
  messages: Message[];
  /** when each person last read each conversation: `${userId}|${threadKey}` → time */
  reads: Record<string, string>;
  notices: Notice[];
  /** text messages (SMS) to send or already sent, newest last; login codes are not kept here */
  sms: SmsEntry[];
  /** one per closed consultation */
  surveys: Survey[];
  catalog: { prices: Record<string, number>; hidden: string[]; custom: { id: string; label: string; tooth: boolean }[] };
  clinic: ClinicInfo;
  /** server only: set once login codes go out by SMS. From then on this is the clinic's real data. */
  live?: boolean;
}

const LOG_LIMIT = 500;
const NOTICE_LIMIT = 400;
const SMS_LIMIT = 500;
const KEY = "daryayenoor-demo-v3";
const OLD_KEYS = ["daryayenoor-demo-v1", "daryayenoor-demo-v2"];
export const emptyDb = (): Db => ({ users: [], sessionUserId: null, otps: {}, cases: [], appointments: [], files: [], payments: [], referrals: [], plans: [], log: [], messages: [], reads: {}, notices: [], sms: [], surveys: [], catalog: { prices: {}, hidden: [], custom: [] }, clinic: { phone: "", address: "", licence: "", hours: "" } });

// The clinic's people, so every panel can be tried before the admin panel exists.
// Mobile numbers, fees and working hours are placeholders until the real ones are entered.
function seedUsers(): User[] {
  const at = "2026-01-01T08:00:00.000Z";
  const person = (id: string, mobile: string, role: Role, firstName: string, lastName: string, extra: Partial<User> = {}): User => ({ id, mobile, role, firstName, lastName, createdAt: at, ...extra });
  const staff = (id: string, mobile: string, role: Role, firstName: string, lastName: string, extra: Partial<User> = {}) => person(id, mobile, role, firstName, lastName, { profileCompletedAt: at, ...extra });
  const hours = (days: number[], from: string, to: string): DayHours[] => days.map((day) => ({ day, from, to }));
  return [
    staff("admin-1", "09124873561", "admin", "نسیم", "چرکس"),
    staff("consultant-1", "09351962084", "consultant", "یگانه", "رحمانی"),
    staff("consultant-2", "09197305428", "consultant", "رها", "ترنجی"),
    staff("doctor-1", "09126408137", "doctor", "مجتبی", "آزادبخت", { specialty: "جراح دهان، فک و صورت", fee: 450000, hours: hours([6, 1, 3], "15:00", "19:00") }),
    staff("doctor-2", "09382751946", "doctor", "رزا", "رضایی", { specialty: "دندانپزشک عمومی", fee: 300000, hours: hours([6, 0, 1, 2, 3], "10:00", "14:00") }),
    staff("doctor-3", "09123596702", "doctor", "محمد", "شفق", { specialty: "متخصص دندانپزشکی ترمیمی", fee: 400000, hours: hours([0, 2, 4], "16:00", "20:00") }),
    // patients are known by name and number only; they fill in the rest when they first log in
    person("patient-1", "09125014873", "patient", "کیان", "کنزی"),
    person("patient-2", "09363829150", "patient", "امین", "کنزی"),
  ];
}

/** What a file must tell about itself; a browser `File` does, and so does a finished upload on the server. */
export interface FileLike {
  name: string;
  type: string;
  size: number;
}

/** Where the data and the uploaded files live for the call that is running. */
export interface Backing {
  /** true on the server: no simulated delay, and reset is an admin's act on everyone's data */
  server: boolean;
  /** the stored data as it is now, or null when nothing has been stored yet */
  load(): Partial<Db> | null;
  save(db: Db): void;
  putBlob(id: string, file: FileLike): Promise<unknown>;
  getBlob(id: string): Promise<Blob | undefined>;
  deleteBlob(id: string): Promise<unknown>;
  clearBlobs(): Promise<unknown>;
  /** forget everything */
  reset(): Promise<unknown>;
}

const browserBacking: Backing = {
  server: false,
  load() {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  save(db) {
    window.localStorage.setItem(KEY, JSON.stringify(db));
  },
  putBlob: (id, file) => browserFiles.putBlob(id, file as unknown as Blob),
  getBlob: (id) => browserFiles.getBlob(id),
  deleteBlob: (id) => browserFiles.deleteBlob(id),
  clearBlobs: () => browserFiles.clearBlobs(),
  async reset() {
    window.localStorage.removeItem(KEY);
    await browserFiles.clearBlobs().catch(() => {});
  },
};

let backing: Backing = browserBacking;
/** The server sets its own backing once, when it starts. */
export function setBacking(b: Backing) {
  backing = b;
}

function read(): Db {
  const stored = backing.load();
  const db: Db = { ...emptyDb(), ...(stored ?? {}) };
  if (!db.users.some((u) => u.role !== "patient")) {
    db.users.push(...seedUsers());
    write(db);
    // data of earlier demo versions was shaped differently; it is dropped
    if (!backing.server && typeof window !== "undefined") {
      for (const k of OLD_KEYS) {
        if (window.localStorage.getItem(k) !== null) {
          window.localStorage.removeItem(k);
          backing.clearBlobs().catch(() => {});
        }
      }
    }
  }
  return db;
}

function write(db: Db) {
  backing.save(db);
}

// the demo waits a moment so its screens behave as they will with a real network in between
const delay = (ms = 300) => (backing.server ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

function me(db: Db): User {
  const user = db.users.find((u) => u.id === db.sessionUserId);
  if (!user || user.disabledAt) throw new ApiError("نشست شما پایان یافته است. دوباره وارد شوید.");
  return user;
}

/** Add a line to the record of who did what. Call before `write`. */
function record(db: Db, actor: User, text: string, patientId?: string, kind?: Activity["kind"]) {
  db.log.push({ id: newId(), at: new Date().toISOString(), actorId: actor.id, actor: displayName(actor), role: actor.role, text, patientId, ...(kind ? { kind } : {}) });
  if (db.log.length > LOG_LIMIT) db.log = db.log.slice(-LOG_LIMIT);
}

const DISABLED = "این حساب غیرفعال شده است. با کلینیک تماس بگیرید.";

const isStaff = (u: User) => u.role !== "patient";

/**
 * Patients may read their own record; a consultant only the patients they have accepted;
 * a doctor only patients with a case they are on; admins any.
 */
function canAccess(db: Db, actor: User, patientId: string): boolean {
  if (!db.users.some((u) => u.id === patientId && u.role === "patient")) return false;
  if (actor.id === patientId) return true;
  if (actor.role === "admin") return true;
  if (actor.role === "consultant") return db.users.some((u) => u.id === patientId && u.consultantId === actor.id);
  if (actor.role === "doctor") return db.cases.some((c) => c.patientId === patientId && c.doctorIds.includes(actor.id));
  return false;
}

function requireAccess(db: Db, patientId: string, write = false): User {
  const actor = me(db);
  if (!canAccess(db, actor, patientId)) throw new ApiError("به پروندهٔ این بیمار دسترسی ندارید.");
  // in the beta, patients only view; changes are made by staff on their behalf
  if (write && !isStaff(actor)) throw new ApiError("در این نسخه، تغییرات توسط اکانت منیجر شما ثبت می‌شود.");
  return actor;
}

/** Opening cases, choosing the team, booking and recording payments are the account manager's work. */
function requireCoordinator(db: Db, patientId: string): User {
  const actor = requireAccess(db, patientId, true);
  if (actor.role !== "consultant" && actor.role !== "admin") throw new ApiError("این کار را اکانت منیجر بیمار انجام می‌دهد.");
  return actor;
}

function requireAdmin(db: Db): User {
  const actor = me(db);
  if (actor.role !== "admin") throw new ApiError("این بخش فقط برای مدیر کلینیک است.");
  return actor;
}

/** Where a person reads about a patient: the patient's own pages, or the patient's file in the staff member's area. */
function fileHref(user: User, patientId: string): string {
  return user.role === "patient" ? "/cases" : `/${user.role}/patient?id=${patientId}`;
}

/**
 * Tell people that something happened. The person who did it is not told, nor is anyone deactivated.
 * `patientId` makes the notice lead to that patient's file; `href` overrides where it leads.
 */
function notify(db: Db, actor: User | null, userIds: (string | undefined)[], text: string, patientId?: string, href?: string) {
  const at = new Date().toISOString();
  for (const id of new Set(userIds)) {
    const user = db.users.find((u) => u.id === id);
    if (!user || user.id === actor?.id || user.disabledAt) continue;
    db.notices.push({ id: newId(), userId: user.id, at, text, href: href ?? (patientId ? fileHref(user, patientId) : undefined) });
  }
  if (db.notices.length > NOTICE_LIMIT) db.notices = db.notices.slice(-NOTICE_LIMIT);
}

/* ---- text messages (SMS) ---- */

/**
 * The text messages the clinic sends, each through its own sms.ir template (the template IDs are
 * set on the server: see src/server/sms.ts). The login code is sent on its own and never kept.
 */
export type SmsKind = "claimed" | "unlocked" | "booked-patient" | "booked-doctor" | "reminder-patient" | "reminder-doctor" | "result" | "late" | "queue" | "new-patient" | "referral" | "survey";

export interface SmsEntry {
  id: string;
  at: string;
  kind: SmsKind;
  userId: string;
  mobile: string;
  /** the template's parameters, by name */
  params: Record<string, string>;
  /** waiting: not handed to sms.ir yet. skipped: SMS is off, or this message's template is not set. */
  status: "waiting" | "sending" | "sent" | "failed" | "skipped";
  /** why it failed or was skipped */
  note?: string;
  doneAt?: string;
}

/** sms.ir keeps each value of a template short; a longer name is cut rather than the message refused. */
const SMS_VALUE_MAX = 25;
const firstNameOf = (u: User) => (u.firstName || displayName(u) || "").trim();

/**
 * Queue a text message for each of these people (anyone deactivated, or without a number, is left
 * out). The server sends what is queued once the change is saved; the browser-only demo only keeps
 * the list, which the admin can read.
 */
function textMessage(db: Db, kind: SmsKind, userIds: (string | undefined)[], params: (user: User) => Record<string, string>) {
  const at = new Date().toISOString();
  for (const id of new Set(userIds)) {
    const user = db.users.find((u) => u.id === id);
    if (!user || user.disabledAt || !user.mobile) continue;
    const values = Object.fromEntries(Object.entries(params(user)).map(([k, v]) => [k, v.trim().slice(0, SMS_VALUE_MAX)]));
    db.sms.push({ id: newId(), at, kind, userId: user.id, mobile: user.mobile, params: values, status: "waiting" });
  }
  if (db.sms.length > SMS_LIMIT) db.sms = db.sms.slice(-SMS_LIMIT);
}

const consultantOf = (db: Db, patientId: string) => db.users.find((u) => u.id === patientId)?.consultantId;
const nameOf = (db: Db, id: string | undefined) => displayName(db.users.find((u) => u.id === id));

function requireDoctor(db: Db): User {
  const actor = me(db);
  if (actor.role !== "doctor") throw new ApiError("این بخش فقط برای پزشکان است.");
  return actor;
}

/* ------------------------------------------------------------------ */
/* Login and profile                                                   */
/* ------------------------------------------------------------------ */

/** Ask for a login code. The demo returns the code so the page can show it as a simulated SMS. */
export async function requestOtp(mobileInput: string): Promise<{ mobile: string; demoCode: string; resendIn: number }> {
  await delay();
  const mobile = normalizeMobile(mobileInput);
  if (!mobile) throw new ApiError("شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.");
  const db = read();
  if (db.users.some((u) => u.mobile === mobile && u.disabledAt)) throw new ApiError(DISABLED);
  const now = Date.now();
  for (const [key, otp] of Object.entries(db.otps)) if (otp.expiresAt + OTP_RESEND_SECONDS * 1000 < now) delete db.otps[key];
  const last = db.otps[mobile];
  if (last && now - last.sentAt < OTP_RESEND_SECONDS * 1000) {
    const wait = Math.ceil((OTP_RESEND_SECONDS * 1000 - (now - last.sentAt)) / 1000);
    throw new ApiError(`برای دریافت کد جدید ${wait} ثانیهٔ دیگر تلاش کنید.`);
  }
  const code = Array.from(crypto.getRandomValues(new Uint32Array(OTP_LENGTH)), (n) => n % 10).join("");
  db.otps[mobile] = { code, sentAt: now, expiresAt: now + OTP_TTL_SECONDS * 1000, attempts: 0 };
  write(db);
  return { mobile, demoCode: code, resendIn: OTP_RESEND_SECONDS };
}

/** Check the code, create the patient account on first login, and start a session. */
export async function verifyOtp(mobileInput: string, codeInput: string): Promise<User> {
  await delay();
  const db = read();
  const code = toEn(codeInput).trim();
  const mobile = normalizeMobile(mobileInput) ?? "";
  const otp = db.otps[mobile];
  if (!otp) throw new ApiError("ابتدا کد تأیید دریافت کنید.");
  if (Date.now() > otp.expiresAt) throw new ApiError("این کد منقضی شده است. کد جدید دریافت کنید.");
  if (otp.attempts >= MAX_ATTEMPTS) throw new ApiError("تعداد تلاش‌ها بیش از حد مجاز شد. کد جدید دریافت کنید.");
  if (otp.code !== code) {
    otp.attempts++;
    write(db);
    throw new ApiError("کد واردشده درست نیست.");
  }
  let user = db.users.find((u) => u.mobile === mobile);
  if (user?.disabledAt) throw new ApiError(DISABLED);
  if (!user) {
    user = { id: newId(), mobile, role: "patient", createdAt: new Date().toISOString() };
    db.users.push(user);
  }
  delete db.otps[mobile];
  db.sessionUserId = user.id;
  write(db);
  return user;
}

export async function getCurrentUser(): Promise<User | null> {
  const db = read();
  return db.users.find((u) => u.id === db.sessionUserId && !u.disabledAt) ?? null;
}

function checkedName(input: { firstName: string; lastName: string }) {
  if (typeof input?.firstName !== "string" || typeof input.lastName !== "string") throw new ApiError("نام و نام خانوادگی را کامل وارد کنید.");
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (firstName.length < 2 || lastName.length < 2) throw new ApiError("نام و نام خانوادگی را کامل وارد کنید.");
  if (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) throw new ApiError(`نام و نام خانوادگی هر کدام حداکثر ${toFa(MAX_NAME_LENGTH)} نویسه باشد.`);
  return { firstName, lastName };
}

/** Save the basic details and the kind of doctor the patient would like, and place the patient in the queue for an account manager. */
export async function completeProfile(input: ProfileInput): Promise<User> {
  await delay();
  const db = read();
  const user = me(db);
  if (user.role !== "patient") throw new ApiError("مشخصات کارکنان را مدیر کلینیک تغییر می‌دهد.");
  if (user.profileCompletedAt) throw new ApiError("مشخصات شما قبلاً ثبت شده است. برای تغییر آن با اکانت منیجر خود تماس بگیرید.");
  const thisYear = currentJalaliYear();
  if (!Number.isInteger(input.birthYear) || input.birthYear > thisYear || input.birthYear < thisYear - 110) throw new ApiError("سال تولد را درست وارد کنید.");
  if (input.gender !== "female" && input.gender !== "male") throw new ApiError("جنسیت را انتخاب کنید.");
  const { firstName, lastName } = checkedName(input);
  // the patient chooses a kind of doctor, never a doctor by name
  const wanted = (typeof input.preferredSpecialty === "string" && input.preferredSpecialty.trim()) || undefined;
  if (wanted && !specialtiesOf(db.users).includes(wanted)) throw new ApiError("این تخصص در حال حاضر در دسترس نیست. تخصص دیگری را انتخاب کنید یا «مطمئن نیستم» را بزنید.");
  const now = new Date().toISOString();
  Object.assign(user, { firstName, lastName, birthYear: input.birthYear, gender: input.gender, preferredSpecialty: wanted, profileCompletedAt: now, queuedAt: user.queuedAt ?? now });
  record(db, user, wanted ? `ثبت‌نام خود را کامل کرد و مشاوره با «${wanted}» را ترجیح داد` : "ثبت‌نام خود را کامل کرد و وارد صف انتظار شد", user.id);
  // every account manager hears of a new patient waiting to be taken on
  textMessage(db, "queue", db.users.filter((u) => u.role === "consultant").map((u) => u.id), () => ({ PATIENT: displayName(user) }));
  write(db);
  return user;
}

export async function logout(): Promise<void> {
  const db = read();
  db.sessionUserId = null;
  write(db);
}

/** Demo only: the clinic's people, so the login page can offer their numbers. */
export async function listDemoAccounts(): Promise<Pick<User, "id" | "mobile" | "role" | "firstName" | "lastName" | "specialty">[]> {
  const ids = new Set(seedUsers().map((u) => u.id));
  return read()
    .users.filter((u) => ids.has(u.id))
    .map(({ id, mobile, role, firstName, lastName, specialty }) => ({ id, mobile, role, firstName, lastName, specialty }));
}

/**
 * Forget everything. In the browser-only demo that is this browser's own data. On the server it is
 * the clinic's whole test data, so only an admin may do it, and the server refuses it altogether
 * once login codes go out by SMS (see src/server/rpc.ts).
 */
export async function resetDemo(): Promise<void> {
  if (backing.server) requireAdmin(read());
  await backing.reset();
}

/** Server only, never callable from outside: take back a login code that could not be sent. */
export async function cancelOtp(mobile: string): Promise<void> {
  const db = read();
  if (!db.otps[mobile]) return;
  delete db.otps[mobile];
  write(db);
}

/**
 * Server only: the moment login codes start going out by SMS. Everything entered while codes were
 * shown on the screen (when anyone could sign in as anyone) is dropped, sample people included, and
 * the clinic's real data starts with the admins named in the server's settings (ADMIN_MOBILE), and
 * nobody else.
 */
export async function startLive(ownerMobiles: string[]): Promise<void> {
  if (backing.load()?.live) return;
  await backing.clearBlobs();
  const now = new Date().toISOString();
  const owners: User[] = ownerMobiles.map((mobile) => ({ id: newId(), mobile, role: "admin", firstName: "مدیر", lastName: "کلینیک", createdAt: now, profileCompletedAt: now }));
  const db: Db = { ...emptyDb(), users: owners, live: true };
  record(db, owners[0], "کلینیک با ورود پیامکی آغاز به کار کرد؛ داده‌های آزمایشی پاک شد");
  write(db);
}

/**
 * Server only: each number in the server's settings (ADMIN_MOBILE) is always an active admin, from
 * the first time it asks for a code: while codes are shown on the screen, and on the day they start
 * going out by SMS, so the clinic's admins can get in and put the real staff in place.
 */
export async function ensureOwner(mobile: string): Promise<void> {
  const db = read();
  let user = db.users.find((u) => u.mobile === mobile);
  if (user && user.role === "admin" && !user.disabledAt) return;
  const now = new Date().toISOString();
  if (!user) {
    user = { id: newId(), mobile, role: "admin", firstName: "مدیر", lastName: "کلینیک", createdAt: now, profileCompletedAt: now };
    db.users.push(user);
  } else {
    Object.assign(user, { role: "admin", disabledAt: undefined, profileCompletedAt: user.profileCompletedAt ?? now, firstName: user.firstName || "مدیر", lastName: user.lastName || "کلینیک" });
  }
  record(db, user, "به‌عنوان مدیر کلینیک (شمارهٔ ثبت‌شده در تنظیمات سرور) شناخته شد");
  write(db);
}

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

/** Name and role of a person, for showing who an account manager or doctor is. */
export async function getPerson(id: string): Promise<User | null> {
  const db = read();
  me(db);
  const u = db.users.find((x) => x.id === id);
  if (!u) return null;
  // staff are visible to everyone signed in; patients only to people with access
  if (u.role === "patient" && !canAccess(db, me(db), u.id)) return null;
  return u.role === "patient" ? u : publicStaff(u, me(db));
}

/** A staff member as others see them: the mobile number, which is also the login, stays with the admin. */
const publicStaff = (u: User, viewer: User): User => (viewer.role === "admin" || viewer.id === u.id ? u : { ...u, mobile: "" });

export async function listDoctors(): Promise<User[]> {
  const db = read();
  const actor = me(db);
  return db.users.filter((u) => u.role === "doctor").map((u) => publicStaff(u, actor));
}

/* ------------------------------------------------------------------ */
/* Account manager's queue                                             */
/* ------------------------------------------------------------------ */

function requireConsultant(db: Db): User {
  const actor = me(db);
  if (actor.role !== "consultant" && actor.role !== "admin") throw new ApiError("این بخش فقط برای اکانت منیجرها است.");
  return actor;
}

/** A patient waiting in the queue, with the number of messages they have already written. */
export type Queued = User & { waitingMessages: number };

const inQueue = (db: Db): Queued[] =>
  db.users
    .filter((u) => u.role === "patient" && u.profileCompletedAt && !u.consultantId && !u.disabledAt)
    .sort((a, b) => (a.queuedAt ?? "").localeCompare(b.queuedAt ?? ""))
    .map((u) => ({ ...u, waitingMessages: db.messages.filter((m) => m.patientId === u.id && m.peer === "consultant").length }));

/** Patients who finished sign-up and have no account manager yet, longest wait first. */
export async function listQueue(): Promise<Queued[]> {
  const db = read();
  requireConsultant(db);
  return inQueue(db);
}

export async function claimPatient(patientId: string): Promise<User> {
  await delay();
  const db = read();
  const actor = me(db);
  if (actor.role !== "consultant") throw new ApiError("بیمار را اکانت منیجر از صف انتظار می‌پذیرد. مدیر می‌تواند بیمار را به یک اکانت منیجر واگذار کند.");
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  if (!patient || patient.disabledAt || !patient.profileCompletedAt) throw new ApiError("این بیمار در صف انتظار نیست.");
  if (patient.consultantId === actor.id) return patient;
  if (patient.consultantId) throw new ApiError("این بیمار را اکانت منیجر دیگری پذیرفته است.");
  patient.consultantId = actor.id;
  patient.claimedAt = new Date().toISOString();
  record(db, actor, "بیمار را از صف انتظار پذیرفت", patient.id);
  notify(db, actor, [patient.id], `${displayName(actor)} اکانت منیجر شما شد و به‌زودی با شما تماس می‌گیرد.`, undefined, "/messages");
  textMessage(db, "claimed", [patient.id], (u) => ({ NAME: firstNameOf(u), MANAGER: displayName(actor) }));
  write(db);
  return patient;
}

/**
 * The account manager has spoken to the patient. Until this is recorded the patient has only the
 * home page, the chat and their profile; from now on the whole panel, and cases can be opened.
 */
export async function confirmContact(patientId: string): Promise<User> {
  const db = read();
  const actor = requireCoordinator(db, patientId);
  const patient = openPatient(db, patientId);
  if (patient.contactedAt) return patient;
  patient.contactedAt = new Date().toISOString();
  record(db, actor, "تماس با بیمار را ثبت کرد", patient.id);
  notify(db, actor, [patient.id], "اکانت منیجر با شما تماس گرفت و دسترسی کامل به پنل شما فعال شد.", undefined, "/home");
  textMessage(db, "unlocked", [patient.id], (u) => ({ NAME: firstNameOf(u) }));
  write(db);
  return patient;
}

export async function listMyPatients(): Promise<User[]> {
  const db = read();
  const actor = requireConsultant(db);
  return db.users.filter((u) => u.role === "patient" && (actor.role === "admin" ? !!u.consultantId : u.consultantId === actor.id)).sort((a, b) => (b.claimedAt ?? "").localeCompare(a.claimedAt ?? ""));
}

export async function getPatient(patientId: string): Promise<User> {
  const db = read();
  requireAccess(db, patientId);
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  if (!patient) throw new ApiError("بیمار پیدا نشد.");
  return patient;
}

/* ------------------------------------------------------------------ */
/* Tooth chart                                                         */
/* ------------------------------------------------------------------ */

/**
 * Everything that is drawn on the patient's teeth. Nobody marks the chart by hand: it is made from
 * the problems the account manager recorded, the doctor's findings and the items of submitted
 * treatment plans. Marks that no longer apply are included with their `until`, so the chart can be
 * shown as it was on an earlier day.
 */
export async function getToothMarks(patientId: string): Promise<ToothMark[]> {
  const db = read();
  requireAccess(db, patientId);
  const name = (id: string) => displayName(db.users.find((u) => u.id === id));
  // teeth pointed at are marked themselves; the teeth of a named area are marked as part of it
  const spread = (teeth: number[], areas: string[]) => {
    const out = new Map<number, string | undefined>(teeth.map((fdi) => [fdi, undefined]));
    for (const a of areas.filter(isArea)) for (const t of areaTeeth(a)) if (!out.has(t.fdi)) out.set(t.fdi, a);
    return [...out];
  };
  const marks: ToothMark[] = [];
  for (const c of db.cases.filter((x) => x.patientId === patientId)) {
    for (const p of c.problems) {
      const note = [p.tags.join("، "), p.text].filter(Boolean).join(": ") || undefined;
      // what the patient said stands until the doctor's diagnosis of the consultation replaces it
      // bleeding gums, as the patient describes them, are shown on the gum
      const state = p.tags.includes("خون‌ریزی لثه") ? "gum_bleeding" : "complaint";
      for (const [fdi, area] of spread(p.teeth, p.areas)) marks.push({ id: `${p.id}-${fdi}`, source: p.id, fdi, area, state, layer: "reported", note, caseId: c.id, date: c.createdAt, until: c.diagnosis?.submittedAt, by: c.createdBy });
    }
    for (const f of c.diagnosis?.findings ?? []) {
      for (const [fdi, area] of spread(f.teeth, f.areas)) marks.push({ id: `${f.id}-${fdi}`, source: f.id, fdi, area, state: f.state, layer: "existing", note: f.note, caseId: c.id, date: f.addedAt, until: f.removedAt, by: name(c.diagnosis!.doctorId) });
    }
  }
  for (const p of db.plans.filter((x) => x.patientId === patientId && x.submittedAt)) {
    for (const i of p.items) {
      const t = TREATMENT_BY_ID[i.treatment];
      if (!t?.state) continue;
      // only a fixed brace shows on the teeth; aligners and plates do not
      if (i.treatment === "orthodontic" && i.options?.appliance && i.options.appliance !== "fixed") continue;
      const teeth = i.teeth ?? (i.fdi ? [i.fdi] : []);
      const spots: [number, string | undefined, string][] =
        t.where === "arch" || t.where === "areas"
          ? // a cleaning or gum treatment with no area named is for the whole mouth
            (t.where === "arch" ? i.arches ?? [] : i.areas?.length ? i.areas : ["all"]).flatMap((a) => spread([], [a]).map(([fdi, area]): [number, string | undefined, string] => [fdi, area, t.state!]))
          : teeth.map((fdi) => [fdi, undefined, i.pontics?.includes(fdi) ? "bridge_pontic" : t.state!]);
      const from = i.addedAt && i.addedAt > p.submittedAt! ? i.addedAt : p.submittedAt!;
      for (const [fdi, area, state] of spots) {
        const base = { source: `plan-${i.id}`, fdi, area, state, surfaces: teeth.length === 1 ? i.surfaces : undefined, note: i.note, caseId: p.caseId, by: name(p.doctorId) };
        marks.push({ ...base, id: `plan-${i.id}-${fdi}-p`, layer: "proposed" as Layer, date: from, until: i.completedAt });
        if (i.completedAt) marks.push({ ...base, id: `plan-${i.id}-${fdi}-c`, layer: "completed" as Layer, date: i.completedAt });
      }
    }
  }
  return marks;
}

/* ------------------------------------------------------------------ */
/* Cases                                                               */
/* ------------------------------------------------------------------ */

export async function listCases(patientId: string): Promise<Case[]> {
  const db = read();
  requireAccess(db, patientId);
  return db.cases.filter((c) => c.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface CaseInput {
  title: string;
  problems: ProblemInput[];
  goal: Goal;
  /** the main doctor; consulting doctors can be brought in once the case exists */
  doctorId: string;
}

/**
 * The doctors of a case: each one an existing doctor, no repeats. Someone newly added must be active;
 * a doctor who was already on the case may stay after being deactivated.
 */
function checkedTeam(db: Db, doctorIds: string[], already: string[] = []): string[] {
  const ids = [...new Set(doctorIds)];
  for (const id of ids) {
    const doctor = db.users.find((u) => u.id === id && u.role === "doctor");
    if (!doctor) throw new ApiError("پزشکان مشاوره فقط از پزشکان کلینیک انتخاب می‌شوند.");
    if (doctor.disabledAt && !already.includes(id)) throw new ApiError(`${displayName(doctor)} دیگر در کلینیک فعال نیست.`);
  }
  return ids;
}

function openPatient(db: Db, patientId: string): User {
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  if (!patient) throw new ApiError("بیمار پیدا نشد.");
  if (patient.disabledAt) throw new ApiError("حساب این بیمار غیرفعال است.");
  return patient;
}

/** Teeth and areas as they are stored: real ones only, no repeats, in order. */
function cleanWhere(teeth: number[], areas: string[]): { teeth: number[]; areas: string[] } {
  return { teeth: [...new Set(teeth)].filter((t) => toothByFdi(t)).sort((a, b) => a - b), areas: [...new Set(areas)].filter(isArea) };
}

/**
 * Open a case from the account manager's form: what the patient complains of, as many problems as
 * there are, each on the teeth pointed at or on a whole area, and the one doctor who takes the case.
 * The chart draws the problems; nobody marks it by hand.
 */
export async function createCase(patientId: string, input: CaseInput): Promise<Case> {
  await delay();
  const db = read();
  const actor = requireCoordinator(db, patientId);
  const patient = openPatient(db, patientId);
  if (!patient.contactedAt) throw new ApiError("پیش از ثبت مشاوره، تماس با بیمار را ثبت کنید.");
  const [doctorId] = checkedTeam(db, [input.doctorId]);
  if (!doctorId) throw new ApiError("پزشک مشاوره را انتخاب کنید.");
  const problems: Problem[] = input.problems
    .map((p) => ({ ...p, ...cleanWhere(p.teeth, p.areas), tags: [...new Set(p.tags)], text: p.text.trim() }))
    .filter((p) => p.text || p.tags.length || p.teeth.length || p.areas.length)
    .map((p) => ({ id: newId(), tags: p.tags, text: p.text, duration: p.duration || undefined, severity: p.severity, teeth: p.teeth, areas: p.areas, unsure: p.teeth.length === 0 && p.areas.length === 0 }));
  if (problems.length === 0 && !input.goal.fullCheckup) throw new ApiError("دست‌کم یک مشکل بیمار را بنویسید، یا معاینهٔ کامل را انتخاب کنید.");
  const number = db.cases.filter((x) => x.patientId === patientId).length + 1;
  const created: Case = {
    id: newId(),
    patientId,
    title: input.title.trim() || problems[0]?.tags[0] || (problems.length === 0 ? "معاینهٔ کامل" : `مشاورهٔ ${toFa(number)}`),
    problems,
    goal: { fullCheckup: input.goal.fullCheckup === true, text: String(input.goal.text ?? "").trim() },
    doctorIds: [doctorId],
    leadDoctorId: doctorId,
    createdAt: new Date().toISOString(),
    createdBy: displayName(actor),
  };
  db.cases.push(created);
  record(db, actor, `مشاورهٔ «${created.title}» را باز کرد`, patientId);
  notify(db, actor, [patientId], `مشاورهٔ «${created.title}» برای شما باز شد.`, patientId);
  notify(db, actor, [doctorId], `مشاورهٔ «${created.title}» (${displayName(patient)}) به شما سپرده شد.`, patientId);
  textMessage(db, "new-patient", [doctorId], () => ({ PATIENT: displayName(patient) }));
  write(db);
  return created;
}

/**
 * Change the doctors of a case after it has been opened: bring in or remove consulting doctors, or
 * hand the case to another main doctor. The main doctor must be one of them.
 */
export async function setCaseTeam(caseId: string, doctorIds: string[], leadDoctorId?: string): Promise<Case> {
  const db = read();
  const found = db.cases.find((c) => c.id === caseId);
  if (!found) throw new ApiError("مشاوره پیدا نشد.");
  const actor = requireCoordinator(db, found.patientId);
  if (found.closedAt) throw new ApiError(CASE_CLOSED);
  const team = checkedTeam(db, doctorIds, found.doctorIds);
  if (team.length === 0) throw new ApiError("هر مشاوره یک پزشک اصلی دارد.");
  const booked = db.appointments.filter((a) => a.caseId === caseId && a.status === "booked" && new Date(a.start) > new Date()).map((a) => a.doctorId);
  const missing = booked.find((id) => !team.includes(id));
  if (missing) throw new ApiError("پزشکی که نوبت فعال دارد را نمی‌توان از مشاوره حذف کرد. ابتدا نوبت را لغو کنید.");
  const lead = team.includes(leadDoctorId ?? "") ? leadDoctorId! : team.includes(found.leadDoctorId ?? "") ? found.leadDoctorId! : team[0];
  const added = team.filter((id) => !found.doctorIds.includes(id));
  const newLead = lead !== found.leadDoctorId;
  found.doctorIds = [lead, ...team.filter((id) => id !== lead)];
  found.leadDoctorId = lead;
  record(db, actor, `پزشکان مشاورهٔ «${found.title}» را تغییر داد`, found.patientId);
  notify(db, actor, added.filter((id) => id !== lead), `به‌عنوان پزشک مشاور به مشاورهٔ «${found.title}» (${nameOf(db, found.patientId)}) اضافه شدید.`, found.patientId);
  if (newLead) notify(db, actor, [lead], `پزشک اصلی مشاورهٔ «${found.title}» (${nameOf(db, found.patientId)}) شدید.`, found.patientId);
  textMessage(db, "new-patient", added, () => ({ PATIENT: nameOf(db, found.patientId) }));
  write(db);
  return found;
}

export interface DiagnosisInput {
  summary: string;
  findings: FindingInput[];
  /** no treatment plan is needed: saving the diagnosis closes the consultation */
  noPlan?: boolean;
}

const sameList = (a: (string | number)[], b: (string | number)[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The main doctor's decision on a case: a summary in words and the findings, each on the teeth
 * pointed at or on a whole area. Saving again replaces the diagnosis; a finding that is gone or
 * changed is kept with the moment it ended, so the chart can still show how things stood before.
 */
export async function saveDiagnosis(caseId: string, input: DiagnosisInput): Promise<Case> {
  await delay();
  const db = read();
  const actor = requireDoctor(db);
  const c = db.cases.find((x) => x.id === caseId);
  if (!c || !c.doctorIds.includes(actor.id)) throw new ApiError("مشاوره پیدا نشد.");
  if (c.leadDoctorId !== actor.id) throw new ApiError("تشخیص را پزشک اصلی مشاوره ثبت می‌کند.");
  if (c.closedAt) throw new ApiError(CASE_CLOSED);
  const summary = input.summary.trim();
  const now = new Date().toISOString();
  const before = c.diagnosis?.findings ?? [];
  const kept = new Set<string>();
  const current: Finding[] = input.findings.map((f, i) => {
    if (typeof f.state !== "string" || !Object.hasOwn(STATE_BY_ID, f.state) || f.state === "complaint" || f.state === "gum_treatment") throw new ApiError(`نوع یافتهٔ ${toFa(i + 1)} را انتخاب کنید.`);
    const where = cleanWhere(f.teeth, f.areas);
    if (where.teeth.length === 0 && where.areas.length === 0) throw new ApiError(`برای یافتهٔ ${toFa(i + 1)} دندان یا ناحیه را مشخص کنید.`);
    const note = f.note?.trim() || undefined;
    const old = before.find((x) => x.id === f.id && !x.removedAt);
    if (old && old.state === f.state && sameList(old.teeth, where.teeth) && sameList(old.areas, where.areas)) {
      kept.add(old.id);
      return { ...old, note };
    }
    return { id: newId(), state: f.state, ...where, note, addedAt: now };
  });
  if (!summary && current.length === 0) throw new ApiError("خلاصهٔ تشخیص را بنویسید یا دست‌کم یک یافته ثبت کنید.");
  const ended = before.filter((x) => !kept.has(x.id)).map((x) => ({ ...x, removedAt: x.removedAt ?? now }));
  const noPlan = input.noPlan === true;
  if (noPlan) {
    // a consultation can only end with its diagnosis if nothing is planned or booked for it
    if (db.plans.some((p) => p.caseId === c.id && p.items.length > 0)) throw new ApiError("این مشاوره طرح درمان دارد. اگر درمانی لازم نیست، ابتدا درمان‌های آن را از بخش «طرح درمان» حذف کنید.");
    if (db.appointments.some((a) => a.caseId === c.id && a.status === "booked" && new Date(a.start).getTime() > Date.now())) throw new ApiError("این مشاوره نوبتی در پیش دارد. برای پایان مشاوره با همین تشخیص، ابتدا آن نوبت را لغو کنید.");
  }
  const first = !c.diagnosis;
  c.diagnosis = { doctorId: actor.id, summary, findings: [...current, ...ended], ...(noPlan ? { noPlan: true } : {}), submittedAt: c.diagnosis?.submittedAt ?? now, updatedAt: now };
  if (first) textMessage(db, "result", [c.patientId], (u) => ({ NAME: firstNameOf(u), KIND: "تشخیص" }));
  if (noPlan) {
    c.closedAt = now;
    record(db, actor, `تشخیص مشاورهٔ «${c.title}» را ثبت کرد؛ طرح درمانی لازم نبود و مشاوره بسته شد`, c.patientId);
    notify(db, actor, [c.patientId, consultantOf(db, c.patientId), ...c.doctorIds], `مشاورهٔ «${c.title}» (${nameOf(db, c.patientId)}) با تشخیص ${displayName(actor)} به پایان رسید؛ طرح درمانی لازم نبود.`, c.patientId);
    openSurvey(db, c, actor);
  } else {
    record(db, actor, first ? `تشخیص مشاورهٔ «${c.title}» را ثبت کرد` : `تشخیص مشاورهٔ «${c.title}» را به‌روز کرد`, c.patientId);
    notify(db, actor, [c.patientId, consultantOf(db, c.patientId)], `${displayName(actor)} تشخیص مشاورهٔ «${c.title}» (${nameOf(db, c.patientId)}) را ${first ? "ثبت" : "به‌روز"} کرد.`, c.patientId);
  }
  write(db);
  return c;
}

const CASE_CLOSED = "این مشاوره بسته شده است. برای ادامه، آن را بازگشایی کنید.";

/** Close a finished case, or open it again. A case with an appointment ahead cannot be closed. */
export async function setCaseClosed(caseId: string, closed: boolean): Promise<Case> {
  const db = read();
  const found = db.cases.find((c) => c.id === caseId);
  if (!found) throw new ApiError("مشاوره پیدا نشد.");
  const actor = requireCoordinator(db, found.patientId);
  if (closed === !!found.closedAt) return found;
  if (closed && db.appointments.some((a) => a.caseId === caseId && a.status === "booked" && new Date(a.start).getTime() > Date.now())) throw new ApiError("این مشاوره نوبت رزروشده دارد. ابتدا نوبت را لغو کنید یا تا پایان آن صبر کنید.");
  found.closedAt = closed ? new Date().toISOString() : undefined;
  record(db, actor, closed ? `مشاورهٔ «${found.title}» را بست` : `مشاورهٔ «${found.title}» را بازگشایی کرد`, found.patientId);
  notify(db, actor, [found.patientId, ...found.doctorIds], closed ? `مشاورهٔ «${found.title}» (${nameOf(db, found.patientId)}) بسته شد.` : `مشاورهٔ «${found.title}» (${nameOf(db, found.patientId)}) بازگشایی شد.`, found.patientId);
  if (closed) openSurvey(db, found, actor);
  write(db);
  return found;
}

/* ------------------------------------------------------------------ */
/* Appointments                                                        */
/* ------------------------------------------------------------------ */

export interface Slot {
  start: string;
  /** HH:MM */
  time: string;
}

/** Free slots (SLOT_MINUTES long) of a doctor on one day (yyyy-mm-dd on the clinic's clock). */
export async function getAvailableSlots(doctorId: string, day: string): Promise<Slot[]> {
  const db = read();
  me(db);
  return freeSlots(db, doctorId, day);
}

const SLOT_MS = SLOT_MINUTES * 60_000;

/** `ignoreId` leaves one appointment out of the count: the one being moved. */
function freeSlots(db: Db, doctorId: string, day: string, ignoreId?: string): Slot[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(clinicTime(day).getTime())) return [];
  const doctor = db.users.find((u) => u.id === doctorId && u.role === "doctor" && !u.disabledAt);
  const weekday = clinicWeekday(clinicTime(day, "12:00"));
  const ranges = (doctor?.hours ?? []).filter((h) => h.day === weekday).sort((a, b) => a.from.localeCompare(b.from));
  const taken = db.appointments.filter((a) => a.doctorId === doctorId && a.status === "booked" && a.id !== ignoreId).map((a) => new Date(a.start).getTime());
  const out: Slot[] = [];
  for (const range of ranges) {
    for (let m = minutesOf(range.from); m + SLOT_MINUTES <= minutesOf(range.to); m += SLOT_MINUTES) {
      const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      const start = clinicTime(day, time).getTime();
      if (start <= Date.now() || taken.some((t) => Math.abs(t - start) < SLOT_MS)) continue;
      out.push({ start: new Date(start).toISOString(), time });
    }
  }
  return out;
}

/** A start time that can be booked: free for the doctor, not too far ahead, and not on top of another appointment of the patient. */
function checkedStart(db: Db, a: { patientId: string; doctorId: string; id?: string }, startInput: string): Date {
  const start = new Date(startInput);
  if (Number.isNaN(start.getTime())) throw new ApiError("زمان نوبت را انتخاب کنید.");
  if (start.getTime() > Date.now() + BOOKING_DAYS_AHEAD * 86_400_000) throw new ApiError(`نوبت را حداکثر تا ${toFa(BOOKING_DAYS_AHEAD)} روز آینده می‌توان رزرو کرد.`);
  if (!freeSlots(db, a.doctorId, isoDay(start), a.id).some((s) => s.start === start.toISOString())) throw new ApiError("این زمان دیگر در دسترس نیست. زمان دیگری انتخاب کنید.");
  if (db.appointments.some((x) => x.patientId === a.patientId && x.status === "booked" && x.id !== a.id && Math.abs(new Date(x.start).getTime() - start.getTime()) < SLOT_MS)) throw new ApiError("بیمار در همین زمان نوبت دیگری دارد.");
  return start;
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export async function bookAppointment(input: { caseId: string; doctorId: string; start: string; type: CallType }): Promise<Appointment> {
  await delay();
  const db = read();
  const found = db.cases.find((c) => c.id === input.caseId);
  if (!found) throw new ApiError("مشاوره پیدا نشد.");
  const actor = requireCoordinator(db, found.patientId);
  const patient = openPatient(db, found.patientId);
  if (found.closedAt) throw new ApiError(CASE_CLOSED);
  if (!found.doctorIds.includes(input.doctorId)) throw new ApiError("ابتدا این پزشک را به مشاوره اضافه کنید.");
  if (input.type !== "video" && input.type !== "voice") throw new ApiError("نوع تماس را انتخاب کنید.");
  if (input.type === "video" && !db.clinic.videoCalls) throw new ApiError(NO_VIDEO);
  const start = checkedStart(db, { patientId: found.patientId, doctorId: input.doctorId }, input.start);
  const doctor = db.users.find((u) => u.id === input.doctorId)!;
  const appointment: Appointment = {
    id: newId(),
    caseId: found.id,
    patientId: found.patientId,
    doctorId: input.doctorId,
    start: start.toISOString(),
    type: input.type,
    status: "booked",
    fee: doctor.fee ?? 0,
    createdAt: new Date().toISOString(),
    createdBy: displayName(actor),
  };
  db.appointments.push(appointment);
  record(db, actor, `برای ${formatDateTime(appointment.start)} با ${displayName(doctor)} نوبت رزرو کرد`, found.patientId);
  notify(db, actor, [found.patientId, doctor.id, patient.consultantId], `نوبت ${displayName(patient)} با ${displayName(doctor)} برای ${formatDateTime(appointment.start)} رزرو شد.`, found.patientId);
  const when = { DATE: formatDay(appointment.start), TIME: formatTime(appointment.start) };
  textMessage(db, "booked-patient", [patient.id], (u) => ({ NAME: firstNameOf(u), DOCTOR: displayName(doctor), ...when }));
  textMessage(db, "booked-doctor", [doctor.id], () => ({ PATIENT: displayName(patient), ...when }));
  write(db);
  return appointment;
}

/** An appointment that the signed-in person may cancel or move: theirs as patient or doctor, or their patient's. */
function changeableAppointment(db: Db, id: string): { a: Appointment; actor: User } {
  const a = db.appointments.find((x) => x.id === id);
  if (!a) throw new ApiError("نوبت پیدا نشد.");
  const actor = requireAccess(db, a.patientId);
  if (actor.role === "doctor" && a.doctorId !== actor.id) throw new ApiError("فقط نوبت‌های خودتان را می‌توانید تغییر دهید.");
  if (a.status !== "booked") throw new ApiError("این نوبت دیگر فعال نیست.");
  if (new Date(a.start).getTime() <= Date.now()) throw new ApiError("زمان این نوبت فرا رسیده یا گذشته است و دیگر نمی‌توان آن را تغییر داد.");
  return { a, actor };
}

/** The patient, the doctor of the appointment and the consultant may each move it to another free time. */
export async function rescheduleAppointment(id: string, startInput: string): Promise<Appointment> {
  await delay();
  const db = read();
  const { a, actor } = changeableAppointment(db, id);
  const start = checkedStart(db, a, startInput).toISOString();
  if (start === a.start) return a;
  const before = a.start;
  a.start = start;
  a.rescheduledAt = new Date().toISOString();
  a.rescheduledBy = displayName(actor);
  a.joined = undefined;
  a.remindedAt = undefined;
  record(db, actor, `نوبت ${formatDateTime(before)} را به ${formatDateTime(start)} منتقل کرد`, a.patientId);
  notify(db, actor, [a.patientId, a.doctorId, consultantOf(db, a.patientId)], `نوبت ${nameOf(db, a.patientId)} با ${nameOf(db, a.doctorId)} از ${formatDateTime(before)} به ${formatDateTime(start)} منتقل شد.`, a.patientId);
  write(db);
  return a;
}

/** Slots an existing appointment could move to on a day. */
export async function getRescheduleSlots(id: string, day: string): Promise<Slot[]> {
  const db = read();
  const { a } = changeableAppointment(db, id);
  return freeSlots(db, a.doctorId, day, a.id);
}

/** One time on a doctor's calendar. */
export interface CalendarSlot {
  start: string;
  /** HH:MM on the clinic's clock */
  time: string;
  /** free to book; booked by someone; or the appointment that is being moved */
  state: "free" | "booked" | "current";
  /** the patient of a booked time, for staff who may see that patient */
  patient?: string;
}

export interface CalendarDay {
  /** yyyy-mm-dd on the clinic's clock */
  day: string;
  /** the doctor works on this day */
  open: boolean;
  slots: CalendarSlot[];
}

/**
 * A doctor's days from today to the end of the booking window: every time within their working
 * hours, free or booked, and booked times outside them too. Times already past are left out.
 */
function calendarOf(db: Db, doctorId: string, viewer: User, movingId?: string): CalendarDay[] {
  const doctor = db.users.find((u) => u.id === doctorId && u.role === "doctor");
  if (!doctor) throw new ApiError("پزشک پیدا نشد.");
  const booked = db.appointments.filter((a) => a.doctorId === doctorId && a.status === "booked");
  const now = Date.now();
  const days: CalendarDay[] = [];
  for (let i = 0; i < BOOKING_DAYS_AHEAD; i++) {
    const day = isoDay(new Date(now + i * 86_400_000));
    const weekday = clinicWeekday(clinicTime(day, "12:00"));
    const ranges = doctor.disabledAt ? [] : (doctor.hours ?? []).filter((h) => h.day === weekday);
    const times = new Set<string>();
    for (const range of ranges) for (let m = minutesOf(range.from); m + SLOT_MINUTES <= minutesOf(range.to); m += SLOT_MINUTES) times.add(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    const dayStart = clinicTime(day).getTime();
    const onDay = booked.filter((a) => {
      const t = new Date(a.start).getTime();
      return t >= dayStart && t < dayStart + 86_400_000;
    });
    // a booking outside the hours (the hours changed after it was made) is still shown
    for (const a of onDay) times.add(toEn(formatTime(a.start)));
    const slots: CalendarSlot[] = [];
    for (const time of [...times].sort()) {
      const start = clinicTime(day, time).getTime();
      if (start <= now) continue;
      const taken = onDay.find((a) => Math.abs(new Date(a.start).getTime() - start) < SLOT_MS);
      if (!taken) {
        if (ranges.length) slots.push({ start: new Date(start).toISOString(), time, state: "free" });
        continue;
      }
      const seen = viewer.role !== "patient" && canAccess(db, viewer, taken.patientId);
      slots.push({ start: new Date(start).toISOString(), time, state: taken.id === movingId ? "current" : "booked", patient: seen ? nameOf(db, taken.patientId) : undefined });
    }
    days.push({ day, open: ranges.length > 0, slots });
  }
  return days;
}

/** A doctor's free and booked times, for the staff who book appointments. */
export async function getDoctorCalendar(doctorId: string): Promise<CalendarDay[]> {
  const db = read();
  const actor = me(db);
  if (actor.role === "patient") throw new ApiError("نوبت را اکانت منیجر رزرو می‌کند.");
  if (actor.role === "doctor" && actor.id !== doctorId) throw new ApiError("فقط تقویم خودتان را می‌بینید.");
  return calendarOf(db, doctorId, actor);
}

/** The calendar of an appointment's doctor, for moving that appointment. */
export async function getRescheduleCalendar(id: string): Promise<CalendarDay[]> {
  const db = read();
  const { a, actor } = changeableAppointment(db, id);
  return calendarOf(db, a.doctorId, actor, a.id);
}

/** The patient, the doctor of the appointment and the consultant may each cancel, until the start time. */
export async function cancelAppointment(id: string): Promise<void> {
  const db = read();
  const { a, actor } = changeableAppointment(db, id);
  a.status = "cancelled";
  a.cancelledBy = displayName(actor);
  record(db, actor, `نوبت ${formatDateTime(a.start)} را لغو کرد`, a.patientId);
  notify(db, actor, [a.patientId, a.doctorId, consultantOf(db, a.patientId)], `نوبت ${nameOf(db, a.patientId)} با ${nameOf(db, a.doctorId)} در ${formatDateTime(a.start)} لغو شد.`, a.patientId);
  write(db);
}

/**
 * Enter the call room of an appointment, as its patient or its doctor. The room opens a few minutes
 * before the start and can be entered until the lateness allowance has passed.
 * `demo` is a look at the room before it opens. In the browser-only demo it counts as entering, so
 * the rest of the flow can be tried without waiting for the slot; on the server nothing is recorded
 * and nobody is told. It never gets anyone past the lateness allowance.
 */
export async function joinCall(id: string, options: { demo?: boolean } = {}): Promise<Appointment> {
  const db = read();
  const actor = me(db);
  const a = db.appointments.find((x) => x.id === id && (x.patientId === actor.id || x.doctorId === actor.id));
  if (!a) throw new ApiError("این نوبت برای شما نیست.");
  if (a.status === "cancelled") throw new ApiError("این نوبت لغو شده است.");
  if (a.type !== "video") throw new ApiError(PHONE_CALL);
  const side = a.patientId === actor.id ? "patient" : "doctor";
  if (a.status === "booked") {
    const phase = appointmentPhase(a);
    if (phase === "upcoming") {
      if (options?.demo !== true) throw new ApiError(`اتاق تماس ${toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از زمان نوبت باز می‌شود.`);
      if (backing.server) return a;
    } else if (phase !== "open" && !a.joined?.[side]) throw new ApiError(`مهلت ${toFa(LATE_WINDOW_MINUTES)} دقیقه‌ای ورود به این تماس گذشته است.`);
  }
  if (!a.joined?.[side] && a.status === "booked") {
    a.joined = { ...a.joined, [side]: new Date().toISOString() };
    record(db, actor, `وارد اتاق تماس نوبت ${formatDateTime(a.start)} شد`, a.patientId);
    notify(db, actor, [side === "patient" ? a.doctorId : a.patientId], `${displayName(actor)} وارد اتاق تماس شد و منتظر شماست.`, undefined, `/call?id=${a.id}`);
    write(db);
  }
  return a;
}

/** One appointment, for its patient or doctor: what the call room needs. */
export async function getCall(id: string): Promise<{ appointment: Appointment; other: string; otherRole: string; side: "patient" | "doctor" }> {
  const db = read();
  const actor = me(db);
  const a = db.appointments.find((x) => x.id === id && (x.patientId === actor.id || x.doctorId === actor.id));
  if (!a) throw new ApiError("این نوبت برای شما نیست.");
  const side = a.patientId === actor.id ? "patient" : "doctor";
  const other = db.users.find((u) => u.id === (side === "patient" ? a.doctorId : a.patientId));
  return { appointment: a, other: displayName(other), otherRole: side === "patient" ? other?.specialty || "پزشک" : "بیمار", side };
}

export async function listAppointments(patientId: string): Promise<Appointment[]> {
  const db = read();
  requireAccess(db, patientId);
  return db.appointments.filter((a) => a.patientId === patientId).sort((a, b) => a.start.localeCompare(b.start));
}

/** Every appointment of the consultant's own patients. */
export async function listMyAppointments(): Promise<Appointment[]> {
  const db = read();
  const actor = requireConsultant(db);
  const mine = new Set(db.users.filter((u) => actor.role === "admin" || u.consultantId === actor.id).map((u) => u.id));
  return db.appointments.filter((a) => mine.has(a.patientId)).sort((a, b) => a.start.localeCompare(b.start));
}

/* ------------------------------------------------------------------ */
/* Media and documents                                                 */
/* ------------------------------------------------------------------ */

export async function listFiles(patientId: string): Promise<MediaFile[]> {
  const db = read();
  requireAccess(db, patientId);
  return db.files.filter((f) => f.patientId === patientId).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function uploadFile(patientId: string, file: FileLike, details: FileDetails): Promise<MediaFile> {
  const db = read();
  const actor = requireAccess(db, patientId, true);
  if (file.size > MAX_FILE_BYTES) throw new ApiError(`حجم «${file.name}» بیشتر از ${toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت است.`);
  if (file.size === 0) throw new ApiError(`فایل «${file.name}» خالی است.`);
  const meta: MediaFile = { id: newId(), patientId, name: file.name, mime: file.type || "application/octet-stream", size: file.size, ...checkedFileDetails(db, patientId, details), uploadedAt: new Date().toISOString(), uploadedBy: displayName(actor), uploadedById: actor.id };
  try {
    await backing.putBlob(meta.id, file);
  } catch {
    throw new ApiError("ذخیرهٔ فایل انجام نشد. دوباره تلاش کنید.");
  }
  // read again: other writes may have happened while the file was being stored
  const fresh = read();
  fresh.files.push(meta);
  record(fresh, actor, `فایل «${meta.name}» را بارگذاری کرد`, patientId);
  write(fresh);
  return meta;
}

/** Change what is said about a file: its consultation, kind, name, date, teeth and note. */
export async function updateFileDetails(fileId: string, details: FileDetails): Promise<MediaFile> {
  const db = read();
  const meta = db.files.find((f) => f.id === fileId);
  if (!meta) throw new ApiError("فایل پیدا نشد.");
  const actor = requireAccess(db, meta.patientId, true);
  if (actor.role === "doctor" && meta.uploadedById !== actor.id) throw new ApiError("جزئیات فایل‌هایی را که دیگران بارگذاری کرده‌اند، اکانت منیجر ویرایش می‌کند.");
  const next = checkedFileDetails(db, meta.patientId, details);
  for (const key of ["caseId", "type", "title", "takenOn", "teeth", "note"] as const) delete meta[key];
  Object.assign(meta, Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)));
  record(db, actor, `جزئیات فایل «${meta.title ?? meta.name}» را ویرایش کرد`, meta.patientId);
  write(db);
  return meta;
}

/** Details of a file, for someone who may read that patient's record; null when there is no such file. */
export async function getFileMeta(fileId: string): Promise<MediaFile | null> {
  const db = read();
  const meta = db.files.find((f) => f.id === fileId);
  if (!meta) return null;
  requireAccess(db, meta.patientId);
  return meta;
}

/** Browser-only demo: the file's contents. On the server the contents are sent by /api/file after the same check. */
export async function getFileBlob(fileId: string): Promise<Blob | null> {
  const meta = await getFileMeta(fileId);
  return meta ? ((await backing.getBlob(fileId)) ?? null) : null;
}

export async function deleteFile(fileId: string): Promise<void> {
  const db = read();
  const meta = db.files.find((f) => f.id === fileId);
  if (!meta) return;
  const actor = requireAccess(db, meta.patientId, true);
  // a doctor removes only what they uploaded themselves; the consultant and the admin keep the documents in order
  if (actor.role === "doctor" && meta.uploadedById !== actor.id) throw new ApiError("فقط فایل‌هایی را که خودتان بارگذاری کرده‌اید می‌توانید حذف کنید.");
  db.files = db.files.filter((f) => f.id !== fileId);
  record(db, actor, `فایل «${meta.name}» را حذف کرد`, meta.patientId);
  write(db);
  await backing.deleteBlob(fileId).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Payments (recorded by staff; nothing is paid inside the app)        */
/* ------------------------------------------------------------------ */

export async function listPayments(patientId: string): Promise<Payment[]> {
  const db = read();
  // money is between the patient and the clinic's office; doctors do not see it
  if (requireAccess(db, patientId).role === "doctor") throw new ApiError("پرداخت‌های بیمار را اکانت منیجر و مدیر کلینیک می‌بینند.");
  return db.payments.filter((p) => p.patientId === patientId).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
}

export async function addPayment(patientId: string, input: { amount: number; description: string; method: string; caseId?: string }): Promise<Payment> {
  const db = read();
  const actor = requireCoordinator(db, patientId);
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new ApiError("مبلغ را به تومان و بزرگ‌تر از صفر وارد کنید.");
  if (!input.description.trim()) throw new ApiError("بنویسید این پرداخت بابت چیست.");
  if (input.caseId && !db.cases.some((c) => c.id === input.caseId && c.patientId === patientId)) throw new ApiError("مشاورهٔ انتخاب‌شده از این بیمار نیست.");
  const payment: Payment = { id: newId(), patientId, caseId: input.caseId, amount: Math.round(input.amount), description: input.description.trim(), method: input.method, paidAt: new Date().toISOString(), recordedBy: displayName(actor) };
  db.payments.push(payment);
  record(db, actor, `پرداخت ${formatToman(payment.amount)} را بابت «${payment.description}» ثبت کرد`, patientId, "payment");
  notify(db, actor, [patientId], `پرداخت ${formatToman(payment.amount)} بابت «${payment.description}» در حساب شما ثبت شد.`, undefined, "/account");
  write(db);
  return payment;
}

export async function removePayment(id: string): Promise<void> {
  const db = read();
  const p = db.payments.find((x) => x.id === id);
  if (!p) return;
  const actor = requireCoordinator(db, p.patientId);
  db.payments = db.payments.filter((x) => x.id !== id);
  record(db, actor, `پرداخت ${formatToman(p.amount)} را از سوابق حذف کرد`, p.patientId, "payment");
  write(db);
}

/* ------------------------------------------------------------------ */
/* Doctor: patients, appointments, working hours                       */
/* ------------------------------------------------------------------ */

/** Patients with at least one open case the doctor is on. */
export async function listDoctorPatients(): Promise<User[]> {
  const db = read();
  const actor = requireDoctor(db);
  const ids = new Set(db.cases.filter((c) => c.doctorIds.includes(actor.id) && !c.closedAt).map((c) => c.patientId));
  return db.users.filter((u) => ids.has(u.id));
}

export async function listDoctorAppointments(): Promise<Appointment[]> {
  const db = read();
  const actor = requireDoctor(db);
  return db.appointments.filter((a) => a.doctorId === actor.id).sort((a, b) => a.start.localeCompare(b.start));
}

/** The doctor records that the call took place, with a short summary for the patient. */
export async function completeAppointment(id: string, summary: string): Promise<Appointment> {
  const db = read();
  const actor = requireDoctor(db);
  const a = db.appointments.find((x) => x.id === id && x.doctorId === actor.id);
  if (!a) throw new ApiError("نوبت پیدا نشد.");
  if (a.status === "cancelled") throw new ApiError("این نوبت لغو شده است.");
  if (new Date(a.start).getTime() > Date.now()) throw new ApiError("نتیجهٔ مشاوره را پس از زمان نوبت می‌توانید ثبت کنید.");
  a.status = "completed";
  a.completedAt = a.completedAt ?? new Date().toISOString();
  a.summary = summary.trim() || undefined;
  record(db, actor, `نتیجهٔ مشاورهٔ ${formatDateTime(a.start)} را ثبت کرد`, a.patientId);
  notify(db, actor, [a.patientId, consultantOf(db, a.patientId)], `${displayName(actor)} نتیجهٔ مشاورهٔ ${formatDateTime(a.start)} با ${nameOf(db, a.patientId)} را ثبت کرد.`, a.patientId);
  write(db);
  return a;
}

/** Replace the doctor's working hours. Booked appointments are not touched. */
export async function setMyHours(hours: DayHours[]): Promise<User> {
  await delay();
  const db = read();
  const actor = requireDoctor(db);
  const clean = hours.map((h) => ({ day: h.day, from: h.from, to: h.to })).sort((a, b) => a.day - b.day || a.from.localeCompare(b.from));
  for (const h of clean) {
    // whole and half hours only, so that slots of different days and ranges line up
    const time = /^([01]\d|2[0-3]):(00|30)$/;
    if (typeof h.from !== "string" || typeof h.to !== "string" || !time.test(h.from) || !time.test(h.to) || !Number.isInteger(h.day) || h.day < 0 || h.day > 6) throw new ApiError("ساعت کاری را با ساعت کامل یا نیم‌ساعت وارد کنید، مانند ۱۰:۰۰ یا ۱۰:۳۰.");
    if (minutesOf(h.to) - minutesOf(h.from) < SLOT_MINUTES) throw new ApiError(`پایان هر بازه باید دست‌کم ${toFa(SLOT_MINUTES)} دقیقه پس از شروع آن باشد.`);
  }
  for (let i = 1; i < clean.length; i++) {
    if (clean[i].day === clean[i - 1].day && clean[i].from < clean[i - 1].to) throw new ApiError("بازه‌های یک روز نباید با هم تداخل داشته باشند.");
  }
  actor.hours = clean;
  record(db, actor, "ساعات کاری خود را تغییر داد");
  write(db);
  return actor;
}

/* ------------------------------------------------------------------ */
/* Referrals to a colleague                                            */
/* ------------------------------------------------------------------ */

export async function listReferrals(patientId: string): Promise<Referral[]> {
  const db = read();
  requireAccess(db, patientId);
  return db.referrals.filter((r) => r.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** A referral as the colleague it was sent to sees it in their list. */
export interface Invitation {
  referral: Referral;
  patientName: string;
  patientAge: number | null;
  caseTitle: string;
  /** the patient's problems, in a line */
  complaint: string;
  from: string;
}

/** Referrals sent to the signed-in doctor, those still waiting for their reply first. */
export async function listInvitations(): Promise<Invitation[]> {
  const db = read();
  const actor = requireDoctor(db);
  return db.referrals
    // a doctor taken off the case no longer reads about its patient
    .filter((r) => r.toDoctorId === actor.id && db.cases.some((c) => c.id === r.caseId && c.doctorIds.includes(actor.id)))
    .sort((a, b) => Number(!!a.repliedAt) - Number(!!b.repliedAt) || b.createdAt.localeCompare(a.createdAt))
    .map((referral) => {
      const patient = db.users.find((u) => u.id === referral.patientId);
      const c = db.cases.find((x) => x.id === referral.caseId);
      const complaint = (c?.problems ?? []).map((p) => [p.tags.join("، "), p.text].filter(Boolean).join(": ")).filter(Boolean).join(" | ");
      return { referral, patientName: displayName(patient), patientAge: patient?.birthYear ? ageFromBirthYear(patient.birthYear) : null, caseTitle: c?.title ?? "", complaint, from: nameOf(db, referral.fromDoctorId) };
    });
}

/**
 * Ask a colleague about a case, in plain words. Nobody has to accept: the colleague becomes a
 * consulting doctor of the case at once and can read the patient's whole file and history.
 */
export async function createReferral(input: { caseId: string; toDoctorId: string; note: string }): Promise<Referral> {
  await delay();
  const db = read();
  const actor = requireDoctor(db);
  const c = db.cases.find((x) => x.id === input.caseId);
  if (!c || !c.doctorIds.includes(actor.id)) throw new ApiError("فقط پزشکان همین مشاوره می‌توانند ارجاع بدهند.");
  if (c.closedAt) throw new ApiError(CASE_CLOSED);
  const target = db.users.find((u) => u.id === input.toDoctorId && u.role === "doctor" && !u.disabledAt);
  if (!target || target.id === actor.id) throw new ApiError("همکار موردنظر را انتخاب کنید.");
  const note = input.note.trim();
  if (!note) throw new ApiError("بنویسید از همکار خود چه می‌خواهید.");
  if (note.length > MAX_MESSAGE_LENGTH) throw new ApiError(`متن ارجاع بلندتر از ${toFa(MAX_MESSAGE_LENGTH)} نویسه است.`);
  if (db.referrals.some((r) => r.caseId === c.id && r.toDoctorId === target.id && r.fromDoctorId === actor.id && !r.repliedAt)) throw new ApiError("ارجاع قبلی شما به این همکار هنوز پاسخ نگرفته است.");
  const referral: Referral = { id: newId(), caseId: c.id, patientId: c.patientId, fromDoctorId: actor.id, toDoctorId: target.id, note, createdAt: new Date().toISOString() };
  db.referrals.push(referral);
  const joined = !c.doctorIds.includes(target.id);
  if (joined) c.doctorIds.push(target.id);
  record(db, actor, joined ? `مشاورهٔ «${c.title}» را به ${displayName(target)} ارجاع داد؛ ${displayName(target)} به‌عنوان پزشک مشاور به این مشاوره پیوست` : `دربارهٔ مشاورهٔ «${c.title}» از ${displayName(target)} نظر خواست`, c.patientId);
  notify(db, actor, [target.id], `${displayName(actor)} مشاورهٔ «${c.title}» (${nameOf(db, c.patientId)}) را به شما ارجاع داد. پروندهٔ بیمار در دسترس شماست.`, undefined, "/doctor");
  textMessage(db, "referral", [target.id], () => ({ PATIENT: nameOf(db, c.patientId), DOCTOR: displayName(actor) }));
  if (joined) notify(db, actor, [c.patientId, consultantOf(db, c.patientId)], `${displayName(target)} به‌عنوان پزشک مشاور به مشاورهٔ «${c.title}» (${nameOf(db, c.patientId)}) اضافه شد.`, c.patientId);
  write(db);
  return referral;
}

/** The colleague's answer to a referral: plain words, given once. */
export async function replyReferral(id: string, text: string): Promise<Referral> {
  await delay();
  const db = read();
  const actor = requireDoctor(db);
  const r = db.referrals.find((x) => x.id === id);
  if (!r || r.toDoctorId !== actor.id) throw new ApiError("پاسخ به این ارجاع با شما نیست.");
  if (r.repliedAt) throw new ApiError("پاسخ این ارجاع قبلاً ثبت شده است.");
  const reply = text.trim();
  if (!reply) throw new ApiError("پاسخ خود را بنویسید.");
  if (reply.length > MAX_MESSAGE_LENGTH) throw new ApiError(`پاسخ بلندتر از ${toFa(MAX_MESSAGE_LENGTH)} نویسه است.`);
  r.reply = reply;
  r.repliedAt = new Date().toISOString();
  record(db, actor, `به ارجاع ${nameOf(db, r.fromDoctorId)} پاسخ داد`, r.patientId);
  notify(db, actor, [r.fromDoctorId, consultantOf(db, r.patientId)], `${displayName(actor)} به ارجاع مشاورهٔ ${nameOf(db, r.patientId)} پاسخ داد.`, r.patientId);
  write(db);
  return r;
}

/* ------------------------------------------------------------------ */
/* Treatment plans                                                     */
/* ------------------------------------------------------------------ */

/** Plans of a patient. Patients see a plan once its doctor has submitted it. */
export async function listPlans(patientId: string): Promise<TreatmentPlan[]> {
  const db = read();
  const actor = requireAccess(db, patientId);
  return db.plans.filter((p) => p.patientId === patientId && (isStaff(actor) || p.submittedAt));
}

/** The plan of a case, for its lead doctor to change. Made on first use. */
function editablePlan(db: Db, caseId: string): TreatmentPlan {
  const actor = me(db);
  const c = db.cases.find((x) => x.id === caseId);
  if (!c) throw new ApiError("مشاوره پیدا نشد.");
  if (actor.role !== "doctor" || c.leadDoctorId !== actor.id) throw new ApiError("طرح درمان را پزشک اصلی مشاوره می‌نویسد.");
  if (c.closedAt) throw new ApiError(CASE_CLOSED);
  let plan = db.plans.find((p) => p.caseId === caseId);
  const now = new Date().toISOString();
  if (!plan) {
    plan = { id: newId(), caseId, patientId: c.patientId, doctorId: actor.id, summary: "", items: [], createdAt: now, updatedAt: now };
    db.plans.push(plan);
  }
  plan.doctorId = actor.id;
  plan.updatedAt = now;
  return plan;
}

export interface PlanItemInput {
  treatment: string;
  title?: string;
  /** the tooth of a one-tooth treatment */
  fdi?: number;
  teeth?: number[];
  /** for a bridge: the teeth it replaces */
  pontics?: number[];
  arches?: string[];
  areas?: string[];
  surfaces?: Surface[];
  options?: Record<string, string>;
  price: number;
  note?: string;
}

/** Where and how a treatment is done, checked against what the treatment asks for. */
function planPlace(treatment: CatalogItem, input: PlanItemInput) {
  const numbers = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isInteger(n)))] : []);
  let teeth = numbers(input.teeth);
  if (teeth.length === 0 && Number.isInteger(input.fdi) && input.fdi) teeth = [input.fdi];
  if (teeth.some((f) => !toothByFdi(f))) throw new ApiError("شمارهٔ دندان درست نیست.");
  if (teeth.length > 32) throw new ApiError("تعداد دندان‌ها بیش از حد است.");
  let pontics: number[] | undefined;
  let arches: string[] | undefined;
  let areas: string[] | undefined;
  switch (treatment.where) {
    case "tooth":
      if (teeth.length > 1) throw new ApiError("این درمان برای یک دندان است.");
      if (treatment.tooth && teeth.length === 0) throw new ApiError("دندان این درمان را مشخص کنید.");
      break;
    case "teeth":
      if (treatment.tooth && teeth.length === 0) throw new ApiError("دست‌کم یک دندان را برای این درمان مشخص کنید.");
      break;
    case "span": {
      if (teeth.length < 2) throw new ApiError("دندان اول و آخر بریج را مشخص کنید.");
      const all = teeth.map((f) => toothByFdi(f)!);
      if (all.some((t) => t.dentition !== "permanent") || new Set(all.map((t) => t.arch)).size > 1) throw new ApiError("دندان‌های بریج باید دائمی و در یک فک باشند.");
      const row = archOrder(teeth);
      const line = archOrder(areaTeeth(all[0].arch).filter((t) => t.dentition === "permanent").map((t) => t.fdi));
      const start = line.indexOf(row[0]);
      if (row.some((f, i) => line[start + i] !== f)) throw new ApiError("دندان‌های بریج باید کنار هم باشند.");
      teeth = row;
      pontics = numbers(input.pontics).filter((f) => teeth.includes(f));
      if (pontics.length === 0 || pontics.length === teeth.length) throw new ApiError("بریج دست‌کم یک دندان پایه و یک دندان جایگزین (پونتیک) دارد.");
      break;
    }
    case "arch":
      arches = ARCHES.map(([id]) => id).filter((a) => Array.isArray(input.arches) && input.arches.includes(a));
      if (arches.length === 0) throw new ApiError("فک این درمان را انتخاب کنید.");
      teeth = [];
      break;
    case "areas":
      areas = Array.isArray(input.areas) ? [...new Set(input.areas.filter(isArea))] : [];
      teeth = [];
      break;
  }
  const surfaces = treatment.surfaces && teeth.length === 1 && Array.isArray(input.surfaces) && input.surfaces.some((x) => SURFACES.includes(x)) ? SURFACES.filter((x) => input.surfaces!.includes(x)) : undefined;
  // each option takes the chosen value if it is one of its choices, and its usual one otherwise
  const given = input.options && typeof input.options === "object" ? input.options : {};
  const options = treatment.options?.length
    ? Object.fromEntries(treatment.options.map((o) => {
        const v = Object.hasOwn(given, o.id) ? given[o.id] : undefined;
        return [o.id, typeof v === "string" && o.choices.some(([id]) => id === v) ? v : o.choices[0][0]];
      }))
    : undefined;
  return { teeth, pontics, arches, areas: areas?.length ? areas : undefined, surfaces, options };
}

export async function addPlanItem(caseId: string, input: PlanItemInput): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  const treatment = catalogOf(db).find((t) => t.id === input.treatment && t.active);
  if (!treatment) throw new ApiError("نوع درمان را انتخاب کنید.");
  const title = input.title?.trim() || (treatment.id === "other" ? "" : treatment.label);
  if (!title) throw new ApiError("عنوان درمان را بنویسید.");
  const place = planPlace(treatment, input);
  // a treatment after all: the consultation no longer ends with the diagnosis alone
  const c = db.cases.find((x) => x.id === caseId);
  if (c?.diagnosis?.noPlan) delete c.diagnosis.noPlan;
  if (!Number.isFinite(input.price) || input.price < 0) throw new ApiError("هزینه را به تومان وارد کنید.");
  plan.items.push({
    id: newId(),
    treatment: treatment.id,
    title,
    fdi: place.teeth[0],
    teeth: place.teeth.length ? place.teeth : undefined,
    pontics: place.pontics,
    arches: place.arches,
    areas: place.areas,
    surfaces: place.surfaces,
    options: place.options,
    price: Math.round(input.price),
    status: "proposed",
    note: typeof input.note === "string" ? input.note.trim() || undefined : undefined,
    addedAt: new Date().toISOString(),
  });
  record(db, me(db), `«${title}» را به طرح درمان افزود`, plan.patientId, plan.submittedAt ? undefined : "plan-draft");
  write(db);
  return plan;
}

export async function removePlanItem(caseId: string, itemId: string): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  const gone = plan.items.find((i) => i.id === itemId);
  plan.items = plan.items.filter((i) => i.id !== itemId);
  if (gone) record(db, me(db), `«${gone.title}» را از طرح درمان حذف کرد`, plan.patientId, plan.submittedAt ? undefined : "plan-draft");
  write(db);
  return plan;
}

/** Move an item between "proposed" and "completed". The chart follows. */
export async function setPlanItemStatus(caseId: string, itemId: string, status: PlanItem["status"]): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  const item = plan.items.find((i) => i.id === itemId);
  if (!item) throw new ApiError("این مورد در طرح درمان نیست.");
  if (status !== "proposed" && status !== "completed") throw new ApiError("وضعیت درمان را انتخاب کنید.");
  item.status = status;
  item.completedAt = status === "completed" ? new Date().toISOString() : undefined;
  record(db, me(db), status === "completed" ? `«${item.title}» را انجام‌شده ثبت کرد` : `«${item.title}» را به درمان‌های پیشنهادی برگرداند`, plan.patientId);
  write(db);
  return plan;
}

export async function setPlanSummary(caseId: string, summary: string): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  if (plan.summary !== summary.trim()) record(db, me(db), "توضیح طرح درمان را تغییر داد", plan.patientId, plan.submittedAt ? undefined : "plan-draft");
  plan.summary = summary.trim();
  write(db);
  return plan;
}

/** Make the plan visible to the patient and draw its items on their chart. */
export async function submitPlan(caseId: string): Promise<TreatmentPlan> {
  await delay();
  const db = read();
  const plan = editablePlan(db, caseId);
  if (plan.items.length === 0) throw new ApiError("دست‌کم یک درمان به طرح اضافه کنید.");
  if (!plan.submittedAt) {
    const actor = me(db);
    record(db, actor, "طرح درمان را برای بیمار ارسال کرد", plan.patientId);
    notify(db, actor, [plan.patientId, consultantOf(db, plan.patientId)], `${displayName(actor)} طرح درمان ${nameOf(db, plan.patientId)} را ارسال کرد.`, plan.patientId);
    textMessage(db, "result", [plan.patientId], (u) => ({ NAME: firstNameOf(u), KIND: "طرح درمان" }));
  }
  plan.submittedAt = plan.submittedAt ?? new Date().toISOString();
  write(db);
  return plan;
}

/* ------------------------------------------------------------------ */
/* Treatment and price list                                            */
/* ------------------------------------------------------------------ */

function catalogOf(db: Db): CatalogItem[] {
  const builtIn = TREATMENTS.filter((t) => t.id !== "other").map((t) => ({ ...t, custom: false }));
  const custom = db.catalog.custom.map((c) => ({ ...CUSTOM_TREATMENT, ...c, state: undefined, custom: true }));
  const listed = [...builtIn, ...custom].map((t) => ({ ...t, price: db.catalog.prices[t.id], active: !db.catalog.hidden.includes(t.id) }));
  // "other" lets a doctor name a treatment that is not on the list; it has no usual price
  return [...listed, { ...TREATMENT_BY_ID.other, custom: false, active: true }];
}

/** The clinic's treatments with their usual prices. Doctors pick from the active ones. */
export async function listTreatments(): Promise<CatalogItem[]> {
  const db = read();
  me(db);
  return catalogOf(db);
}

/** Set or clear the usual price of a treatment, or stop offering it. */
export async function setTreatment(id: string, change: { price?: number | null; active?: boolean }): Promise<CatalogItem[]> {
  const db = read();
  const actor = requireAdmin(db);
  const item = catalogOf(db).find((t) => t.id === id && t.id !== "other");
  if (!item) throw new ApiError("این درمان در فهرست نیست.");
  if (change.price !== undefined) {
    if (change.price === null) delete db.catalog.prices[id];
    else if (!Number.isFinite(change.price) || change.price < 0) throw new ApiError("تعرفه را به تومان وارد کنید.");
    else db.catalog.prices[id] = Math.round(change.price);
    record(db, actor, change.price === null ? `تعرفهٔ «${item.label}» را پاک کرد` : `تعرفهٔ «${item.label}» را ${formatToman(Math.round(change.price))} تعیین کرد`);
  }
  if (change.active !== undefined) {
    db.catalog.hidden = db.catalog.hidden.filter((x) => x !== id);
    if (!change.active) db.catalog.hidden.push(id);
    record(db, actor, `«${item.label}» را ${change.active ? "به فهرست درمان‌ها برگرداند" : "از فهرست درمان‌های قابل انتخاب برداشت"}`);
  }
  write(db);
  return catalogOf(db);
}

/** Add a treatment of the clinic's own to the list. */
export async function addTreatment(input: { label: string; price?: number; tooth: boolean }): Promise<CatalogItem[]> {
  const db = read();
  const actor = requireAdmin(db);
  const label = input.label.trim();
  if (label.length < 2) throw new ApiError("نام درمان را بنویسید.");
  if (catalogOf(db).some((t) => t.label === label)) throw new ApiError("درمانی با این نام در فهرست هست.");
  if (input.price !== undefined && (!Number.isFinite(input.price) || input.price < 0)) throw new ApiError("تعرفه را به تومان وارد کنید.");
  const id = `custom-${newId()}`;
  db.catalog.custom.push({ id, label, tooth: input.tooth });
  if (input.price) db.catalog.prices[id] = Math.round(input.price);
  record(db, actor, `درمان «${label}» را به فهرست افزود`);
  write(db);
  return catalogOf(db);
}

/** Remove a treatment the clinic added. Plans that already contain it keep their line. */
export async function removeTreatment(id: string): Promise<CatalogItem[]> {
  const db = read();
  const actor = requireAdmin(db);
  const item = db.catalog.custom.find((c) => c.id === id);
  if (!item) throw new ApiError("فقط درمان‌هایی که کلینیک اضافه کرده حذف می‌شوند.");
  db.catalog.custom = db.catalog.custom.filter((c) => c.id !== id);
  delete db.catalog.prices[id];
  db.catalog.hidden = db.catalog.hidden.filter((x) => x !== id);
  record(db, actor, `درمان «${item.label}» را از فهرست حذف کرد`);
  write(db);
  return catalogOf(db);
}

/* ------------------------------------------------------------------ */
/* Admin: people, patients, clinic details, activity                   */
/* ------------------------------------------------------------------ */

export async function listUsers(): Promise<User[]> {
  const db = read();
  requireAdmin(db);
  return db.users;
}

export interface UserInput {
  firstName: string;
  lastName: string;
  mobile: string;
  // doctors only
  specialty?: string;
  fee?: number;
}

function checkedUser(db: Db, input: UserInput, role: Role, selfId?: string) {
  const { firstName, lastName } = checkedName(input);
  const mobile = normalizeMobile(input.mobile);
  if (!mobile) throw new ApiError("شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.");
  if (db.users.some((u) => u.mobile === mobile && u.id !== selfId)) throw new ApiError("این شماره موبایل برای شخص دیگری ثبت شده است.");
  if (role !== "doctor") return { firstName, lastName, mobile };
  const specialty = input.specialty?.trim() ?? "";
  if (!specialty) throw new ApiError("تخصص پزشک را بنویسید.");
  if (input.fee === undefined || !Number.isFinite(input.fee) || input.fee < 0) throw new ApiError("هزینهٔ مشاورهٔ پزشک را به تومان وارد کنید.");
  return { firstName, lastName, mobile, specialty, fee: Math.round(input.fee) };
}

const ROLE_NAME: Record<Role, string> = { admin: "مدیر", consultant: "اکانت منیجر", doctor: "پزشک", patient: "بیمار" };

/** Add a person. Staff can log in straight away; a patient completes their details on first login. */
export async function createUser(role: Role, input: UserInput): Promise<User> {
  await delay();
  const db = read();
  const actor = requireAdmin(db);
  if (typeof role !== "string" || !Object.hasOwn(ROLE_NAME, role)) throw new ApiError("نقش انتخاب‌شده شناخته‌شده نیست.");
  const now = new Date().toISOString();
  const user: User = { id: newId(), role, createdAt: now, ...checkedUser(db, input, role), ...(role === "patient" ? {} : { profileCompletedAt: now }), ...(role === "doctor" ? { hours: [] } : {}) };
  db.users.push(user);
  record(db, actor, `${displayName(user)} را با نقش ${ROLE_NAME[role]} اضافه کرد`, role === "patient" ? user.id : undefined);
  write(db);
  return user;
}

export async function updateUser(id: string, input: UserInput): Promise<User> {
  await delay();
  const db = read();
  const actor = requireAdmin(db);
  const user = db.users.find((u) => u.id === id);
  if (!user) throw new ApiError("این شخص پیدا نشد.");
  Object.assign(user, checkedUser(db, input, user.role, user.id));
  record(db, actor, `مشخصات ${displayName(user)} را ویرایش کرد`, user.role === "patient" ? user.id : undefined);
  write(db);
  return user;
}

/** Stop or restore a person's access. Their records stay as they are. */
export async function setUserActive(id: string, active: boolean): Promise<User> {
  const db = read();
  const actor = requireAdmin(db);
  const user = db.users.find((u) => u.id === id);
  if (!user) throw new ApiError("این شخص پیدا نشد.");
  if (user.id === actor.id) throw new ApiError("نمی‌توانید حساب خودتان را غیرفعال کنید.");
  if (active === !user.disabledAt) return user;
  user.disabledAt = active ? undefined : new Date().toISOString();
  record(db, actor, `حساب ${displayName(user)} را ${active ? "دوباره فعال" : "غیرفعال"} کرد`, user.role === "patient" ? user.id : undefined);
  if (!active) {
    // nobody is left waiting for someone who can no longer come
    const ahead = db.appointments.filter((a) => a.status === "booked" && new Date(a.start).getTime() > Date.now() && (a.doctorId === user.id || a.patientId === user.id));
    for (const a of ahead) {
      a.status = "cancelled";
      a.cancelledBy = "کلینیک";
      record(db, actor, `نوبت ${formatDateTime(a.start)} با ${nameOf(db, a.doctorId)} را لغو کرد، چون حساب ${displayName(user)} غیرفعال شد`, a.patientId);
      notify(db, actor, [a.patientId, a.doctorId, consultantOf(db, a.patientId)], `نوبت ${nameOf(db, a.patientId)} با ${nameOf(db, a.doctorId)} در ${formatDateTime(a.start)} لغو شد. کلینیک برای نوبت تازه هماهنگ می‌کند.`, a.patientId);
    }
    if (user.role === "consultant") {
      // their patients go back to the queue for another account manager, or for the admin to hand over
      for (const patient of db.users.filter((u) => u.role === "patient" && u.consultantId === user.id)) {
        patient.consultantId = undefined;
        patient.claimedAt = undefined;
        patient.queuedAt = new Date().toISOString();
        patient.lateNoticeAt = undefined;
        record(db, actor, `بیمار را به صف انتظار برگرداند، چون حساب ${displayName(user)} غیرفعال شد`, patient.id);
        notify(db, actor, [patient.id], "اکانت منیجر شما تغییر می‌کند. اکانت منیجر تازهٔ کلینیک به‌زودی با شما تماس می‌گیرد.", undefined, "/home");
      }
    }
  }
  write(db);
  return user;
}

/** Every patient, newest first. */
export async function listAllPatients(): Promise<User[]> {
  const db = read();
  requireAdmin(db);
  return db.users.filter((u) => u.role === "patient").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Give a patient to an account manager, from the queue or from another account manager. */
export async function assignConsultant(patientId: string, consultantId: string): Promise<User> {
  const db = read();
  const actor = requireAdmin(db);
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  if (!patient) throw new ApiError("بیمار پیدا نشد.");
  const consultant = db.users.find((u) => u.id === consultantId && u.role === "consultant" && !u.disabledAt);
  if (!consultant) throw new ApiError("یک اکانت منیجر فعال را انتخاب کنید.");
  if (patient.consultantId === consultant.id) return patient;
  const before = db.users.find((u) => u.id === patient.consultantId);
  patient.consultantId = consultant.id;
  patient.claimedAt = patient.claimedAt ?? new Date().toISOString();
  // an earlier account manager's conversation comes along as history, not as unread messages;
  // what a patient wrote while waiting in the queue is still unanswered, so it stays unread
  if (before && db.messages.some((m) => m.patientId === patient.id && m.peer === "consultant")) db.reads[`${consultant.id}|${threadKey(patient.id, "consultant")}`] = new Date().toISOString();
  notify(db, actor, [patient.id], `${displayName(consultant)} اکانت منیجر شما شد.`, undefined, "/messages");
  notify(db, actor, [consultant.id], `بیمار ${displayName(patient)} به شما واگذار شد.`, patient.id);
  record(db, actor, before ? `بیمار را از ${displayName(before)} به ${displayName(consultant)} منتقل کرد` : `بیمار را به ${displayName(consultant)} واگذار کرد`, patient.id);
  write(db);
  return patient;
}

/** The whole clinic at a glance. */
export interface Overview {
  patients: number;
  /** patients waiting for an account manager, longest wait first */
  queue: Queued[];
  openCases: number;
  upcoming: Appointment[];
  submittedPlans: number;
  /** toman */
  paid: number;
}

export async function getOverview(): Promise<Overview> {
  const db = read();
  requireAdmin(db);
  const patients = db.users.filter((u) => u.role === "patient");
  return {
    patients: patients.length,
    queue: inQueue(db),
    openCases: db.cases.filter((c) => !c.closedAt).length,
    upcoming: upcoming(db.appointments).sort((a, b) => a.start.localeCompare(b.start)),
    submittedPlans: db.plans.filter((p) => p.submittedAt).length,
    paid: db.payments.reduce((sum, p) => sum + p.amount, 0),
  };
}

/** Who did what, newest first. */
export async function listActivity(): Promise<Activity[]> {
  const db = read();
  requireAdmin(db);
  const name = (id?: string) => (id ? displayName(db.users.find((u) => u.id === id)) : undefined);
  return [...db.log].reverse().map((a) => ({ ...a, patient: name(a.patientId) }));
}

/** Clinic contact details. Anyone may read them; they are shown on the login page. */
export async function getClinicInfo(): Promise<ClinicInfo> {
  return read().clinic;
}

export async function setClinicInfo(input: ClinicInfo): Promise<ClinicInfo> {
  await delay();
  const db = read();
  const actor = requireAdmin(db);
  db.clinic = { phone: input.phone.trim(), address: input.address.trim(), licence: input.licence.trim(), hours: input.hours.trim(), videoCalls: db.clinic.videoCalls };
  record(db, actor, "اطلاعات تماس کلینیک را ویرایش کرد");
  write(db);
  return db.clinic;
}

const NO_VIDEO = "تماس تصویری در حال حاضر فعال نیست؛ نوبت را به‌صورت تماس تلفنی رزرو کنید.";
const PHONE_CALL = "این نوبت تماس تلفنی است و اتاق تماس ندارد؛ پزشک در زمان نوبت با شمارهٔ موبایل بیمار تماس می‌گیرد.";

/**
 * Turn video calls on or off for the whole clinic. Turned off, calls are booked as phone calls only (the
 * doctor rings the patient's number), and every video call still to come becomes a phone call; its
 * patient and doctor are told.
 */
export async function setVideoCalls(on: boolean): Promise<ClinicInfo> {
  await delay();
  const db = read();
  const actor = requireAdmin(db);
  const want = on === true;
  if (want === !!db.clinic.videoCalls) return db.clinic;
  db.clinic.videoCalls = want;
  if (!want) {
    for (const a of db.appointments) {
      // calls already over keep what they were
      if (a.status !== "booked" || a.type !== "video" || new Date(a.start).getTime() + SLOT_MINUTES * 60_000 < Date.now()) continue;
      a.type = "voice";
      notify(db, actor, [a.patientId, a.doctorId], `تماس ${nameOf(db, a.patientId)} با ${nameOf(db, a.doctorId)} در ${formatDateTime(a.start)} به‌صورت تماس تلفنی انجام می‌شود؛ پزشک با شمارهٔ موبایل بیمار تماس می‌گیرد.`, a.patientId);
    }
  }
  record(db, actor, want ? "تماس تصویری را فعال کرد" : "تماس تصویری را غیرفعال کرد؛ تماس‌ها فقط تلفنی است");
  write(db);
  return db.clinic;
}

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

const threadKey = (patientId: string, peer: string) => `${patientId}:${peer}`;
const inThread = (patientId: string, peer: string) => (m: Message) => m.patientId === patientId && m.peer === peer;

/**
 * The conversations a patient has: one with their account manager, from the moment they finish signing
 * up (what they write while waiting is read by whoever takes them on), and one with each doctor they
 * have an appointment with. A conversation stays once it has messages.
 */
function peersOf(db: Db, patient: User): string[] {
  const peers = new Set<string>();
  if (patient.profileCompletedAt) peers.add("consultant");
  for (const a of db.appointments) if (a.patientId === patient.id && a.status !== "cancelled") peers.add(a.doctorId);
  for (const m of db.messages) if (m.patientId === patient.id) peers.add(m.peer);
  return [...peers];
}

/**
 * What a person may do with a conversation. The patient and the staff member they talk to write;
 * the patient's account manager reads the conversations with doctors; an admin reads all of them.
 */
function describeThread(db: Db, actor: User, patient: User, peer: string): Thread | null {
  if (!canAccess(db, actor, patient.id) || !peersOf(db, patient).includes(peer)) return null;
  const kind = peer === "consultant" ? "consultant" : "doctor";
  const staff = db.users.find((u) => u.id === (kind === "consultant" ? patient.consultantId : peer));
  const isPatient = actor.id === patient.id;
  const isStaffSide = !!staff && actor.id === staff.id;
  if (actor.role === "doctor" && !isStaffSide) return null;
  const participant = isPatient || isStaffSide;
  const staffName = staff ? displayName(staff) : kind === "consultant" ? "اکانت منیجر" : "پزشک";
  const staffRole = kind === "consultant" ? "اکانت منیجر" : staff?.specialty || "پزشک";

  // a patient who is still in the queue can already write; the account manager who takes them on reads it
  const waiting = kind === "consultant" && !staff;
  let closed: string | undefined;
  if (waiting && isPatient) closed = patient.disabledAt ? "حساب این بیمار غیرفعال است." : undefined;
  else if (!staff) closed = "هنوز اکانت منیجری برای این بیمار تعیین نشده است.";
  else if (staff.disabledAt) closed = `${staffName} دیگر در کلینیک فعال نیست و این گفت‌وگو بسته شده است.`;
  else if (patient.disabledAt) closed = "حساب این بیمار غیرفعال است.";
  else if (kind === "doctor" && !db.cases.some((c) => c.patientId === patient.id && c.doctorIds.includes(peer))) closed = `${staffName} دیگر پزشک این بیمار نیست و این گفت‌وگو بسته شده است.`;
  else if (kind === "doctor" && !db.appointments.some((a) => a.patientId === patient.id && a.doctorId === peer && a.status !== "cancelled")) closed = `نوبت با ${staffName} لغو شده است. با رزرو نوبت تازه، این گفت‌وگو دوباره باز می‌شود.`;
  else if (!participant) closed = "شما این گفت‌وگو را فقط می‌بینید.";

  const key = threadKey(patient.id, peer);
  const messages = db.messages.filter(inThread(patient.id, peer));
  const last = messages[messages.length - 1];
  const readAt = db.reads[`${actor.id}|${key}`] ?? "";
  return {
    key,
    patientId: patient.id,
    peer,
    kind,
    title: isPatient ? staffName : isStaffSide ? displayName(patient) : staffName,
    subtitle: isPatient ? (kind === "consultant" ? (waiting ? "به‌زودی تعیین می‌شود" : "اکانت منیجر شما") : staffRole) : isStaffSide ? "بیمار" : `${staffRole}، گفت‌وگو با ${displayName(patient)}`,
    counterpartId: isPatient ? staff?.id : isStaffSide ? patient.id : undefined,
    participant,
    canWrite: participant && !closed,
    closed,
    notice: waiting && isPatient && !closed ? "هنوز اکانت منیجری برای شما تعیین نشده است. پیام خود را بنویسید؛ اکانت منیجری که شما را می‌پذیرد آن را می‌خواند." : undefined,
    visibleTo: kind === "consultant" ? "مدیر کلینیک نیز می‌تواند این گفت‌وگو را ببیند." : "اکانت منیجر بیمار و مدیر کلینیک نیز می‌توانند این گفت‌وگو را ببینند.",
    last: last && { text: last.text || "فایل پیوست", at: last.at, mine: last.senderId === actor.id },
    unread: participant ? messages.filter((m) => m.senderId !== actor.id && m.at > readAt).length : 0,
  };
}

function threadsFor(db: Db, actor: User, patientId?: string): Thread[] {
  let patients: User[];
  if (actor.role === "patient") patients = [actor];
  else if (patientId) patients = db.users.filter((u) => u.id === patientId && u.role === "patient");
  else if (actor.role === "admin") patients = [];
  else patients = db.users.filter((u) => u.role === "patient" && canAccess(db, actor, u.id));
  const threads = patients.flatMap((p) => peersOf(db, p).map((peer) => describeThread(db, actor, p, peer))).filter((t): t is Thread => !!t);
  // across all patients a staff member sees only their own conversations; the rest are reached from a patient's file
  const shown = patientId || actor.role === "patient" ? threads : threads.filter((t) => t.participant);
  // a person's own conversations come first, then the most recent
  return shown.sort((a, b) => Number(b.participant) - Number(a.participant) || (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || a.title.localeCompare(b.title, "fa"));
}

/** The signed-in person's conversations; with a patient given, every conversation of that patient they may see. */
export async function listThreads(patientId?: string): Promise<Thread[]> {
  const db = read();
  return threadsFor(db, me(db), patientId);
}

/** Number of messages waiting for the signed-in person. */
export async function countUnread(): Promise<number> {
  const db = read();
  const actor = db.users.find((u) => u.id === db.sessionUserId);
  if (!actor || actor.disabledAt || actor.role === "admin") return 0;
  return threadsFor(db, actor).reduce((sum, t) => sum + t.unread, 0);
}

function openThread(db: Db, patientId: string, peer: string): { actor: User; thread: Thread } {
  const actor = me(db);
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  const thread = patient && describeThread(db, actor, patient, peer);
  if (!thread) throw new ApiError("این گفت‌وگو در دسترس شما نیست.");
  return { actor, thread };
}

export async function getThread(patientId: string, peer: string): Promise<{ thread: Thread; messages: ChatMessage[] }> {
  const db = read();
  const { actor, thread } = openThread(db, patientId, peer);
  const messages = db.messages.filter(inThread(patientId, peer)).map((m): ChatMessage => {
    const sender = db.users.find((u) => u.id === m.senderId);
    return { ...m, sender: displayName(sender), senderRole: sender?.role ?? "patient", mine: m.senderId === actor.id, fromPatient: m.senderId === patientId, file: m.fileId ? (db.files.find((f) => f.id === m.fileId) ?? null) : undefined };
  });
  return { thread, messages };
}

/** Remember that the signed-in person has seen the conversation up to now. */
export async function markThreadRead(patientId: string, peer: string): Promise<void> {
  const db = read();
  const { actor, thread } = openThread(db, patientId, peer);
  if (!thread.participant || thread.unread === 0) return;
  db.reads[`${actor.id}|${thread.key}`] = new Date().toISOString();
  write(db);
}

/** Send a text, a file, or both. A file sent here is also kept in the patient's documents. */
export async function sendMessage(patientId: string, peer: string, input: { text: string; file?: FileLike | null }): Promise<Message> {
  const db = read();
  const { actor, thread } = openThread(db, patientId, peer);
  if (!thread.canWrite) throw new ApiError(thread.closed ?? "در این گفت‌وگو نمی‌توانید پیام بفرستید.");
  const text = input.text.trim();
  const file = input.file ?? null;
  if (!text && !file) throw new ApiError("پیام خالی است.");
  if (text.length > MAX_MESSAGE_LENGTH) throw new ApiError(`پیام بلندتر از ${toFa(MAX_MESSAGE_LENGTH)} نویسه است. آن را کوتاه‌تر کنید یا در چند پیام بفرستید.`);
  let meta: MediaFile | undefined;
  if (file) {
    if (file.size > MAX_FILE_BYTES) throw new ApiError(`حجم «${file.name}» بیشتر از ${toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت است.`);
    if (file.size === 0) throw new ApiError(`فایل «${file.name}» خالی است.`);
    const stored = db.files.reduce((sum, f) => sum + (f.uploadedById === actor.id ? f.size : 0), 0);
    if (actor.role === "patient" && stored + file.size > PATIENT_FILES_BYTES) throw new ApiError("فضای فایل‌های شما پر شده است. برای فرستادن فایل بیشتر با اکانت منیجر خود هماهنگ کنید.");
    const mime = file.type || "application/octet-stream";
    meta = { id: newId(), patientId, name: file.name, mime, size: file.size, kind: mime.startsWith("image/") ? "photo" : "document", uploadedAt: new Date().toISOString(), uploadedBy: displayName(actor), uploadedById: actor.id };
    try {
      await backing.putBlob(meta.id, file);
    } catch {
      throw new ApiError("ذخیرهٔ فایل انجام نشد. دوباره تلاش کنید.");
    }
  }
  // read again: other writes may have happened while the file was being stored
  const fresh = read();
  const message: Message = { id: newId(), patientId, peer, senderId: actor.id, text, fileId: meta?.id, at: new Date().toISOString() };
  fresh.messages.push(message);
  fresh.reads[`${actor.id}|${thread.key}`] = message.at;
  if (meta) {
    fresh.files.push(meta);
    record(fresh, actor, `فایل «${meta.name}» را در گفت‌وگو فرستاد`, patientId);
  }
  write(fresh);
  return message;
}

/* ------------------------------------------------------------------ */
/* Notices and the patient's timeline                                  */
/* ------------------------------------------------------------------ */

/** The signed-in person's notices, newest first. */
export async function listNotices(): Promise<Notice[]> {
  const db = read();
  const actor = me(db);
  return db.notices
    .filter((n) => n.userId === actor.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 40);
}

export async function countUnreadNotices(): Promise<number> {
  const db = read();
  const actor = db.users.find((u) => u.id === db.sessionUserId);
  return actor && !actor.disabledAt ? db.notices.filter((n) => n.userId === actor.id && !n.readAt).length : 0;
}

export async function markNoticesRead(): Promise<void> {
  const db = read();
  const actor = me(db);
  const unread = db.notices.filter((n) => n.userId === actor.id && !n.readAt);
  if (unread.length === 0) return;
  const now = new Date().toISOString();
  for (const n of unread) n.readAt = now;
  write(db);
}

/** What has been done on a patient's account, newest first: for the patient and for staff with access. */
export async function listTimeline(patientId: string): Promise<Activity[]> {
  const db = read();
  const actor = requireAccess(db, patientId);
  // the same lines are kept from the same people as in the lists themselves: money from doctors,
  // and a plan that has not been sent yet from the patient
  const hidden = actor.role === "doctor" ? "payment" : actor.role === "patient" ? "plan-draft" : null;
  return db.log.filter((a) => a.patientId === patientId && (!a.kind || a.kind !== hidden)).reverse();
}

/* ------------------------------------------------------------------ */
/* Surveys                                                             */
/* ------------------------------------------------------------------ */

/** What the patient is asked once a consultation is over. One per consultation. */
export interface Survey {
  id: string;
  caseId: string;
  patientId: string;
  createdAt: string;
  /** who the patient is asked about: the main doctor and the account manager when the consultation closed */
  doctorId?: string;
  consultantId?: string;
  answeredAt?: string;
  /** 1 to 5 stars */
  overall?: number;
  doctor?: number;
  consultant?: number;
  recommend?: boolean;
  comment?: string;
}

/** A survey with the names it is read with. */
export interface SurveyView extends Survey {
  caseTitle: string;
  patientName: string;
  doctorName: string;
  consultantName: string;
}

export interface SurveyInput {
  overall: number;
  doctor?: number;
  consultant?: number;
  recommend: boolean;
  comment?: string;
}

/** A closed consultation gets its survey, once: closing it again after reopening does not ask twice. */
function openSurvey(db: Db, c: Case, actor: User | null) {
  if (db.surveys.some((s) => s.caseId === c.id)) return;
  const survey: Survey = { id: newId(), caseId: c.id, patientId: c.patientId, createdAt: new Date().toISOString(), doctorId: c.leadDoctorId ?? c.doctorIds[0], consultantId: consultantOf(db, c.patientId) };
  db.surveys.push(survey);
  notify(db, actor, [c.patientId], `مشاورهٔ «${c.title}» به پایان رسید. لطفاً در نظرسنجی کوتاه آن شرکت کنید؛ نظر شما به بهتر شدن خدمات کلینیک کمک می‌کند.`, undefined, `/survey?id=${survey.id}`);
  textMessage(db, "survey", [c.patientId], (u) => ({ NAME: firstNameOf(u) }));
}

const surveyView = (db: Db, s: Survey): SurveyView => ({
  ...s,
  caseTitle: db.cases.find((c) => c.id === s.caseId)?.title ?? "",
  patientName: nameOf(db, s.patientId),
  doctorName: nameOf(db, s.doctorId),
  consultantName: nameOf(db, s.consultantId),
});

/** A patient's own surveys; an admin's: everyone's. Newest first. */
export async function listSurveys(): Promise<SurveyView[]> {
  const db = read();
  const actor = me(db);
  if (actor.role !== "patient" && actor.role !== "admin") throw new ApiError("نتیجهٔ نظرسنجی‌ها را مدیر کلینیک می‌بیند.");
  return db.surveys
    .filter((s) => actor.role === "admin" || s.patientId === actor.id)
    .map((s) => surveyView(db, s))
    .reverse();
}

const stars = (n: unknown, what: string): number => {
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 5) throw new ApiError(`برای ${what} از یک تا پنج ستاره انتخاب کنید.`);
  return n;
};

/** The patient answers their survey, once. */
export async function answerSurvey(id: string, input: SurveyInput): Promise<SurveyView> {
  await delay();
  const db = read();
  const actor = me(db);
  const survey = db.surveys.find((s) => s.id === id && s.patientId === actor.id);
  if (!survey) throw new ApiError("نظرسنجی پیدا نشد.");
  if (survey.answeredAt) throw new ApiError("پاسخ شما به این نظرسنجی قبلاً ثبت شده است. سپاسگزاریم.");
  if (typeof input.recommend !== "boolean") throw new ApiError("بگویید ما را به دیگران پیشنهاد می‌کنید یا نه.");
  const comment = String(input.comment ?? "").trim();
  if (comment.length > MAX_SURVEY_COMMENT) throw new ApiError(`توضیحات بلندتر از ${toFa(MAX_SURVEY_COMMENT)} نویسه است.`);
  Object.assign(survey, {
    overall: stars(input.overall, "تجربهٔ کلی"),
    doctor: survey.doctorId ? stars(input.doctor, "پزشک") : undefined,
    consultant: survey.consultantId ? stars(input.consultant, "اکانت منیجر") : undefined,
    recommend: input.recommend,
    comment: comment || undefined,
    answeredAt: new Date().toISOString(),
  });
  const c = db.cases.find((x) => x.id === survey.caseId);
  record(db, actor, `در نظرسنجی مشاورهٔ «${c?.title ?? ""}» شرکت کرد`, actor.id);
  notify(db, actor, db.users.filter((u) => u.role === "admin").map((u) => u.id), `${displayName(actor)} به نظرسنجی مشاورهٔ «${c?.title ?? ""}» پاسخ داد (${toFa(survey.overall!)} از ۵).`, undefined, "/admin/surveys");
  write(db);
  return surveyView(db, survey);
}

/* ------------------------------------------------------------------ */
/* The walkthrough at a patient's first visit                          */
/* ------------------------------------------------------------------ */

/** The patient has finished or skipped the walkthrough of their panel; it is not shown again. */
export async function markTourSeen(): Promise<User> {
  const db = read();
  const actor = me(db);
  if (actor.tourSeenAt) return actor;
  actor.tourSeenAt = new Date().toISOString();
  write(db);
  return actor;
}

/* ------------------------------------------------------------------ */
/* Text messages: the admin's list, and the server's sending           */
/* ------------------------------------------------------------------ */

/**
 * Whether text messages go out, and which of their sms.ir templates are set up. Only the server
 * knows (it reads its settings in place of this answer); the browser-only demo sends none. Admin only.
 */
export async function getSmsSetup(): Promise<{ live: boolean; templates: Record<string, boolean> }> {
  const db = read();
  requireAdmin(db);
  return { live: false, templates: {} };
}

/** Every text message the clinic sent or would have sent, newest first. Admin only. */
export async function listSms(): Promise<SmsEntry[]> {
  const db = read();
  requireAdmin(db);
  return [...db.sms].reverse();
}

/** Server only: hand the waiting messages to the sender, marking them so no other request sends them too. */
export async function takeSms(): Promise<SmsEntry[]> {
  const db = read();
  const due = db.sms.filter((m) => m.status === "waiting");
  if (due.length === 0) return [];
  for (const m of due) m.status = "sending";
  write(db);
  return due.map((m) => ({ ...m, params: { ...m.params } }));
}

/** Server only: what became of the messages that were handed to the sender. */
export async function settleSms(results: { id: string; status: "sent" | "failed" | "skipped"; note?: string }[]): Promise<void> {
  const db = read();
  const at = new Date().toISOString();
  for (const r of results) {
    const m = db.sms.find((x) => x.id === r.id);
    if (m) Object.assign(m, { status: r.status, note: r.note, doneAt: at });
  }
  write(db);
}

/**
 * Things that happen because time has passed, run now and then by the server (and on a host's
 * schedule after the move): a patient no account manager has taken on within the promised time is
 * told so, with an apology, once; the patient and the doctor of each call are reminded of it an hour
 * before. Returns how many things it did.
 */
export async function sweepDue(): Promise<number> {
  const db = read();
  const now = Date.now();
  let done = 0;
  for (const u of db.users) {
    if (u.role !== "patient" || u.disabledAt || !u.profileCompletedAt || u.consultantId || u.lateNoticeAt || !u.queuedAt) continue;
    const waited = now - new Date(u.queuedAt).getTime();
    // only within the day: someone who waited far longer (data from before this existed) is not written to now
    if (waited < CONSULTANT_PROMISE_MINUTES * 60_000 || waited > 24 * 60 * 60_000) continue;
    u.lateNoticeAt = new Date(now).toISOString();
    notify(db, null, [u.id], `پوزش می‌خواهیم؛ اکانت منیجرهای کلینیک در ${toFa(CONSULTANT_PROMISE_MINUTES)} دقیقهٔ گذشته فرصت پذیرش شما را نداشتند. به‌زودی با شما تماس می‌گیریم.`, undefined, "/home");
    textMessage(db, "late", [u.id], (p) => ({ NAME: firstNameOf(p) }));
    done++;
  }
  // the reminder before each call, once; never after the call has begun
  for (const a of db.appointments) {
    if (a.status !== "booked" || a.remindedAt) continue;
    const start = new Date(a.start).getTime();
    const due = start - REMINDER_MINUTES_BEFORE * 60_000;
    if (now < due || now >= start) continue;
    a.remindedAt = new Date(now).toISOString();
    done++;
    // booked inside the hour: the booking message has only just told them. A moved call is reminded,
    // since moving it sends no text message.
    if (!a.rescheduledAt && new Date(a.createdAt).getTime() >= due) continue;
    const patient = db.users.find((u) => u.id === a.patientId);
    const doctor = db.users.find((u) => u.id === a.doctorId);
    if (!patient || !doctor) continue;
    const time = formatTime(a.start);
    if (a.type === "video") {
      const room = `/call?id=${a.id}`;
      notify(db, null, [patient.id], `یادآوری: تماس تصویری شما با ${displayName(doctor)} ساعت ${time} آغاز می‌شود. اتاق تماس ${toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از آن باز می‌شود.`, undefined, room);
      notify(db, null, [doctor.id], `یادآوری: تماس تصویری با ${displayName(patient)} ساعت ${time} آغاز می‌شود.`, undefined, room);
    } else {
      // a phone call: the doctor rings the patient's own number
      notify(db, null, [patient.id], `یادآوری: ${displayName(doctor)} ساعت ${time} با شمارهٔ موبایل شما تماس می‌گیرد.`, a.patientId);
      notify(db, null, [doctor.id], `یادآوری: ساعت ${time} با ${displayName(patient)} به شمارهٔ ${toFa(patient.mobile)} تماس بگیرید.`, a.patientId);
    }
    textMessage(db, "reminder-patient", [patient.id], (u) => ({ NAME: firstNameOf(u), DOCTOR: displayName(doctor), TIME: time }));
    textMessage(db, "reminder-doctor", [doctor.id], () => ({ PATIENT: displayName(patient), TIME: time, MOBILE: patient.mobile }));
  }
  // a message handed to sms.ir by a server that stopped before writing down the answer
  for (const m of db.sms) {
    if (m.status === "sending" && now - new Date(m.at).getTime() > 15 * 60_000) {
      Object.assign(m, { status: "failed", note: "پاسخ سرویس پیامک ثبت نشد", doneAt: new Date(now).toISOString() });
      done++;
    }
  }
  if (done) write(db);
  return done;
}

// Derived status (caseStatus, appointmentPhase, upcoming) is in shared.ts.
