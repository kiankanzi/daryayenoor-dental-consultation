import { LAYER_BY_ID, STATE_BY_ID, type ToothMark, type Layer } from "./tooth-states";
import type { Surface } from "./teeth";
import type { CallType, FileKind, Severity } from "./case-meta";
import { BOOKING_DAYS_AHEAD, CALL_OPENS_MINUTES_BEFORE, LATE_WINDOW_MINUTES, MAX_FILE_BYTES, SLOT_MINUTES } from "./case-meta";
import { clearBlobs, deleteBlob, getBlob, putBlob } from "./files";
import { clinicTime, clinicWeekday, formatDateTime, formatToman, isValidNationalId, isoDay, normalizeMobile, toEn, toFa } from "./format";
import { TREATMENTS, TREATMENT_BY_ID } from "./treatments";
import { toothByFdi } from "./teeth";

// Data layer of the demo build.
//
// Every function here is async and shaped like a server call. In this static demo they read and
// write the browser's own storage, and the login code is returned to the screen instead of being
// sent by SMS. The server version keeps these signatures and replaces the bodies with HTTP calls
// (sms.ir for the code, PostgreSQL for the data), where the permission checks below are enforced
// for real.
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
  /** ISO date, Gregorian */
  birthDate?: string;
  gender?: Gender;
  nationalId?: string;
  createdAt: string;
  profileCompletedAt?: string;
  /** when the patient entered the consultant queue */
  queuedAt?: string;
  consultantId?: string;
  claimedAt?: string;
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
  birthDate: string;
  gender: Gender;
  nationalId?: string;
}

export interface Complaint {
  text: string;
  tags: string[];
  duration?: string;
  severity?: Severity;
  teeth: number[];
  /** the patient cannot tell which tooth it is */
  unsureTooth: boolean;
}

export interface Goal {
  fullCheckup: boolean;
  text: string;
}

export interface Case {
  id: string;
  patientId: string;
  title: string;
  complaint: Complaint;
  goal: Goal;
  doctorIds: string[];
  leadDoctorId?: string;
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
  /** when each side first entered the call room */
  joined?: { patient?: string; doctor?: string };
}

export type Answer = "pending" | "accepted" | "declined";

/** A doctor on a case asking a colleague to join it. The colleague and the patient must both accept. */
export interface Referral {
  id: string;
  caseId: string;
  patientId: string;
  fromDoctorId: string;
  toDoctorId: string;
  /** teeth the colleague is asked to look at */
  teeth: number[];
  note: string;
  createdAt: string;
  colleague: Answer;
  patient: Answer;
  /** who answered for the patient; in the beta this is their consultant */
  patientAnsweredBy?: string;
  cancelledAt?: string;
  /** the colleague's review is finished; the highlighted teeth leave the chart */
  closedAt?: string;
}

export type ReferralStatus = "pending" | "active" | "declined" | "cancelled" | "closed";

export interface PlanItem {
  id: string;
  /** id from the treatment list */
  treatment: string;
  /** shown name; the treatment's label unless the doctor wrote their own */
  title: string;
  fdi?: number;
  surfaces?: Surface[];
  /** toman */
  price: number;
  status: "proposed" | "completed";
  note?: string;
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
  uploadedAt: string;
  uploadedBy: string;
  uploadedById?: string;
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

/** One message in a conversation between a patient and their consultant or one of their doctors. */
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
}

export class ApiError extends Error {}

export const OTP_LENGTH = 5;
export const OTP_TTL_SECONDS = 120;
export const OTP_RESEND_SECONDS = 60;
export const CONSULTANT_PROMISE_MINUTES = 30;
const MAX_ATTEMPTS = 5;

interface Db {
  users: User[];
  sessionUserId: string | null;
  /** login codes waiting to be entered, by mobile number */
  otps: Record<string, { code: string; expiresAt: number; sentAt: number; attempts: number }>;
  marks: Record<string, ToothMark[]>;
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
  catalog: { prices: Record<string, number>; hidden: string[]; custom: { id: string; label: string; tooth: boolean }[] };
  clinic: ClinicInfo;
}

const LOG_LIMIT = 500;
const NOTICE_LIMIT = 400;
const KEY = "daryayenoor-demo-v2";
const OLD_KEYS = ["daryayenoor-demo-v1"];
const empty = (): Db => ({ users: [], sessionUserId: null, otps: {}, marks: {}, cases: [], appointments: [], files: [], payments: [], referrals: [], plans: [], log: [], messages: [], reads: {}, notices: [], catalog: { prices: {}, hidden: [], custom: [] }, clinic: { phone: "", address: "", licence: "", hours: "" } });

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

function read(): Db {
  if (typeof window === "undefined") return empty();
  let db: Db;
  try {
    const raw = window.localStorage.getItem(KEY);
    db = raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    db = empty();
  }
  if (!db.users.some((u) => u.role !== "patient")) {
    db.users.push(...seedUsers());
    write(db);
    // data of earlier demo versions had other sample people; it is dropped
    for (const k of OLD_KEYS) {
      if (window.localStorage.getItem(k) !== null) {
        window.localStorage.removeItem(k);
        clearBlobs().catch(() => {});
      }
    }
  }
  return db;
}

function write(db: Db) {
  window.localStorage.setItem(KEY, JSON.stringify(db));
}

const delay = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

export function displayName(u: Pick<User, "firstName" | "lastName" | "role"> | undefined | null): string {
  if (!u) return "";
  const name = `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim();
  return u.role === "doctor" ? `دکتر ${name}` : name;
}

function me(db: Db): User {
  const user = db.users.find((u) => u.id === db.sessionUserId);
  if (!user || user.disabledAt) throw new ApiError("نشست شما پایان یافته است. دوباره وارد شوید.");
  return user;
}

/** Add a line to the record of who did what. Call before `write`. */
function record(db: Db, actor: User, text: string, patientId?: string) {
  db.log.push({ id: newId(), at: new Date().toISOString(), actorId: actor.id, actor: displayName(actor), role: actor.role, text, patientId });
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
  if (write && !isStaff(actor)) throw new ApiError("در این نسخه، تغییرات توسط مشاور شما ثبت می‌شود.");
  return actor;
}

/** Opening cases, choosing the team, booking and recording payments are the consultant's work. */
function requireCoordinator(db: Db, patientId: string): User {
  const actor = requireAccess(db, patientId, true);
  if (actor.role !== "consultant" && actor.role !== "admin") throw new ApiError("این کار را مشاور بیمار انجام می‌دهد.");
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

/** Save the basic details and place the patient in the consultant queue. */
export async function completeProfile(input: ProfileInput): Promise<User> {
  await delay();
  const db = read();
  const user = me(db);
  if (user.role !== "patient") throw new ApiError("مشخصات کارکنان را مدیر کلینیک تغییر می‌دهد.");
  if (user.profileCompletedAt) throw new ApiError("مشخصات شما قبلاً ثبت شده است. برای تغییر آن با مشاور خود تماس بگیرید.");
  const born = /^\d{4}-\d{2}-\d{2}$/.test(input.birthDate) ? new Date(`${input.birthDate}T00:00:00Z`) : null;
  if (!born || Number.isNaN(born.getTime()) || born.toISOString().slice(0, 10) !== input.birthDate) throw new ApiError("تاریخ تولد را درست وارد کنید.");
  if (input.birthDate > isoDay(new Date()) || born.getUTCFullYear() < new Date().getUTCFullYear() - 120) throw new ApiError("تاریخ تولد واردشده درست نیست.");
  if (input.gender !== "female" && input.gender !== "male") throw new ApiError("جنسیت را انتخاب کنید.");
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (firstName.length < 2 || lastName.length < 2) throw new ApiError("نام و نام خانوادگی را کامل وارد کنید.");
  const nationalId = input.nationalId ? toEn(input.nationalId).trim() : "";
  if (nationalId && !isValidNationalId(nationalId)) throw new ApiError("کد ملی واردشده معتبر نیست.");
  const now = new Date().toISOString();
  Object.assign(user, { firstName, lastName, birthDate: input.birthDate, gender: input.gender, nationalId: nationalId || undefined, profileCompletedAt: now, queuedAt: user.queuedAt ?? now });
  record(db, user, "ثبت‌نام خود را کامل کرد و وارد صف مشاوره شد", user.id);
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

/** Demo only: forget everything stored in this browser. */
export async function resetDemo(): Promise<void> {
  window.localStorage.removeItem(KEY);
  await clearBlobs().catch(() => {});
}

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

/** Name and role of a person, for showing who a consultant or doctor is. */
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
/* Consultant queue                                                    */
/* ------------------------------------------------------------------ */

function requireConsultant(db: Db): User {
  const actor = me(db);
  if (actor.role !== "consultant" && actor.role !== "admin") throw new ApiError("این بخش فقط برای مشاوران است.");
  return actor;
}

/** Patients who finished sign-up and have no consultant yet, longest wait first. */
export async function listQueue(): Promise<User[]> {
  const db = read();
  requireConsultant(db);
  return db.users.filter((u) => u.role === "patient" && u.profileCompletedAt && !u.consultantId && !u.disabledAt).sort((a, b) => (a.queuedAt ?? "").localeCompare(b.queuedAt ?? ""));
}

export async function claimPatient(patientId: string): Promise<User> {
  await delay();
  const db = read();
  const actor = me(db);
  if (actor.role !== "consultant") throw new ApiError("بیمار را مشاور از صف انتظار می‌پذیرد. مدیر می‌تواند بیمار را به یک مشاور واگذار کند.");
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  if (!patient || patient.disabledAt || !patient.profileCompletedAt) throw new ApiError("این بیمار در صف انتظار نیست.");
  if (patient.consultantId === actor.id) return patient;
  if (patient.consultantId) throw new ApiError("این بیمار را مشاور دیگری پذیرفته است.");
  patient.consultantId = actor.id;
  patient.claimedAt = new Date().toISOString();
  record(db, actor, "بیمار را از صف انتظار پذیرفت", patient.id);
  notify(db, actor, [patient.id], `${displayName(actor)} مشاور شما شد و به‌زودی با شما تماس می‌گیرد.`, undefined, "/messages");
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
 * Everything recorded on the patient's teeth: records made on the chart itself, teeth a doctor
 * highlighted when referring to a colleague, and the items of submitted treatment plans.
 * The last two are `locked`: they change with the referral or the plan, not on the chart.
 */
export async function getToothMarks(patientId: string): Promise<ToothMark[]> {
  const db = read();
  requireAccess(db, patientId);
  const name = (id: string) => displayName(db.users.find((u) => u.id === id));
  const fromReferrals: ToothMark[] = db.referrals
    .filter((r) => r.patientId === patientId && ["pending", "active"].includes(referralStatus(r)))
    // once the colleague has left the care team there is nothing left to review
    .filter((r) => referralStatus(r) === "pending" || db.cases.some((c) => c.id === r.caseId && c.doctorIds.includes(r.toDoctorId)))
    .flatMap((r) => r.teeth.map((fdi) => ({ id: `ref-${r.id}-${fdi}`, fdi, state: "review", layer: "referral" as Layer, note: r.note || undefined, caseId: r.caseId, date: r.createdAt, by: name(r.fromDoctorId), locked: true })));
  const fromPlans: ToothMark[] = db.plans
    .filter((p) => p.patientId === patientId && p.submittedAt)
    .flatMap((p) =>
      p.items
        .filter((i) => i.fdi && TREATMENT_BY_ID[i.treatment]?.state)
        .map((i) => ({ id: `plan-${i.id}`, fdi: i.fdi!, state: TREATMENT_BY_ID[i.treatment].state!, layer: i.status as Layer, surfaces: i.surfaces, note: i.note, caseId: p.caseId, date: i.completedAt ?? p.submittedAt!, by: name(p.doctorId), locked: true })),
    );
  return [...(db.marks[patientId] ?? []), ...fromReferrals, ...fromPlans];
}

export interface MarkInput {
  fdi: number;
  state: string;
  layer: Layer;
  surfaces?: Surface[];
  note?: string;
  caseId?: string;
}

export async function addToothMark(patientId: string, input: MarkInput): Promise<ToothMark> {
  const db = read();
  const actor = requireAccess(db, patientId, true);
  if (!toothByFdi(input.fdi) || !STATE_BY_ID[input.state]) throw new ApiError("دندان یا وضعیت انتخاب‌شده شناخته‌شده نیست.");
  // teeth highlighted for a colleague come from the referral itself, not from the chart
  if (!LAYER_BY_ID[input.layer] || input.layer === "referral") throw new ApiError("این لایه را نمی‌توان روی نمودار ثبت کرد.");
  if (input.caseId && !db.cases.some((c) => c.id === input.caseId && c.patientId === patientId)) throw new ApiError("پروندهٔ انتخاب‌شده از این بیمار نیست.");
  const mark: ToothMark = {
    id: newId(),
    fdi: input.fdi,
    state: input.state,
    layer: input.layer,
    surfaces: input.surfaces?.length ? input.surfaces : undefined,
    note: input.note?.trim() || undefined,
    caseId: input.caseId,
    date: new Date().toISOString(),
    by: displayName(actor),
  };
  db.marks[patientId] = [...(db.marks[patientId] ?? []), mark];
  record(db, actor, `روی دندان ${toFa(mark.fdi)} «${STATE_BY_ID[mark.state]?.label ?? mark.state}» را ثبت کرد`, patientId);
  write(db);
  return mark;
}

export async function removeToothMark(patientId: string, markId: string): Promise<void> {
  const db = read();
  const actor = requireAccess(db, patientId, true);
  const gone = (db.marks[patientId] ?? []).find((m) => m.id === markId);
  if (!gone) return;
  db.marks[patientId] = (db.marks[patientId] ?? []).filter((m) => m.id !== markId);
  record(db, actor, `«${STATE_BY_ID[gone.state]?.label ?? gone.state}» را از دندان ${toFa(gone.fdi)} حذف کرد`, patientId);
  write(db);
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
  complaint: Complaint;
  goal: Goal;
  doctorIds: string[];
  leadDoctorId?: string;
}

/**
 * The doctors of a case: each one an existing doctor, no repeats. Someone newly added must be active;
 * a doctor who was already on the case may stay after being deactivated.
 */
function checkedTeam(db: Db, doctorIds: string[], already: string[] = []): string[] {
  const ids = [...new Set(doctorIds)];
  for (const id of ids) {
    const doctor = db.users.find((u) => u.id === id && u.role === "doctor");
    if (!doctor) throw new ApiError("تیم درمان فقط از پزشکان کلینیک تشکیل می‌شود.");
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

/** Open a case. Teeth named in the complaint are also marked on the chart as reported by the patient. */
export async function createCase(patientId: string, input: CaseInput): Promise<Case> {
  await delay();
  const db = read();
  const actor = requireCoordinator(db, patientId);
  const patient = openPatient(db, patientId);
  const doctorIds = checkedTeam(db, input.doctorIds);
  const c = input.complaint;
  if (!c.text.trim() && c.tags.length === 0 && c.teeth.length === 0 && !input.goal.fullCheckup) throw new ApiError("مشکل بیمار را با متن، برچسب یا انتخاب دندان مشخص کنید، یا معاینهٔ کامل را انتخاب کنید.");
  const number = db.cases.filter((x) => x.patientId === patientId).length + 1;
  const created: Case = {
    id: newId(),
    patientId,
    title: input.title.trim() || c.tags[0] || (input.goal.fullCheckup ? "معاینهٔ کامل" : `پروندهٔ ${toFa(number)}`),
    complaint: { ...c, text: c.text.trim() },
    goal: { ...input.goal, text: input.goal.text.trim() },
    doctorIds,
    leadDoctorId: doctorIds.includes(input.leadDoctorId ?? "") ? input.leadDoctorId : doctorIds[0],
    createdAt: new Date().toISOString(),
    createdBy: displayName(actor),
  };
  db.cases.push(created);
  const marks = db.marks[patientId] ?? [];
  for (const fdi of c.teeth.filter((t) => toothByFdi(t))) {
    marks.push({ id: newId(), fdi, state: "complaint", layer: "reported", note: c.text.trim() || undefined, caseId: created.id, date: created.createdAt, by: created.createdBy });
  }
  db.marks[patientId] = marks;
  record(db, actor, `پروندهٔ «${created.title}» را باز کرد`, patientId);
  notify(db, actor, [patientId], `پروندهٔ «${created.title}» برای شما باز شد.`, patientId);
  notify(db, actor, doctorIds, `به تیم درمان پروندهٔ «${created.title}» (${displayName(patient)}) اضافه شدید.`, patientId);
  write(db);
  return created;
}

/** Change who is on a case. The lead doctor must be one of them. */
export async function setCaseTeam(caseId: string, doctorIds: string[], leadDoctorId?: string): Promise<Case> {
  const db = read();
  const found = db.cases.find((c) => c.id === caseId);
  if (!found) throw new ApiError("پرونده پیدا نشد.");
  const actor = requireCoordinator(db, found.patientId);
  if (found.closedAt) throw new ApiError(CASE_CLOSED);
  const team = checkedTeam(db, doctorIds, found.doctorIds);
  const booked = db.appointments.filter((a) => a.caseId === caseId && a.status === "booked" && new Date(a.start) > new Date()).map((a) => a.doctorId);
  const missing = booked.find((id) => !team.includes(id));
  if (missing) throw new ApiError("پزشکی که نوبت فعال دارد را نمی‌توان از پرونده حذف کرد. ابتدا نوبت را لغو کنید.");
  const added = team.filter((id) => !found.doctorIds.includes(id));
  found.doctorIds = team;
  found.leadDoctorId = team.includes(leadDoctorId ?? "") ? leadDoctorId : team[0];
  record(db, actor, `تیم درمان پروندهٔ «${found.title}» را تغییر داد`, found.patientId);
  notify(db, actor, added, `به تیم درمان پروندهٔ «${found.title}» (${nameOf(db, found.patientId)}) اضافه شدید.`, found.patientId);
  write(db);
  return found;
}

const CASE_CLOSED = "این پرونده بسته شده است. برای ادامه، آن را بازگشایی کنید.";

/** Close a finished case, or open it again. A case with an appointment ahead cannot be closed. */
export async function setCaseClosed(caseId: string, closed: boolean): Promise<Case> {
  const db = read();
  const found = db.cases.find((c) => c.id === caseId);
  if (!found) throw new ApiError("پرونده پیدا نشد.");
  const actor = requireCoordinator(db, found.patientId);
  if (closed === !!found.closedAt) return found;
  if (closed && db.appointments.some((a) => a.caseId === caseId && a.status === "booked" && new Date(a.start).getTime() > Date.now())) throw new ApiError("این پرونده نوبت رزروشده دارد. ابتدا نوبت را لغو کنید یا تا پایان آن صبر کنید.");
  found.closedAt = closed ? new Date().toISOString() : undefined;
  record(db, actor, closed ? `پروندهٔ «${found.title}» را بست` : `پروندهٔ «${found.title}» را بازگشایی کرد`, found.patientId);
  notify(db, actor, [found.patientId, ...found.doctorIds], closed ? `پروندهٔ «${found.title}» (${nameOf(db, found.patientId)}) بسته شد.` : `پروندهٔ «${found.title}» (${nameOf(db, found.patientId)}) بازگشایی شد.`, found.patientId);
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

/** Free 30-minute slots of a doctor on one day (yyyy-mm-dd on the clinic's clock). */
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
  if (!found) throw new ApiError("پرونده پیدا نشد.");
  const actor = requireCoordinator(db, found.patientId);
  const patient = openPatient(db, found.patientId);
  if (found.closedAt) throw new ApiError(CASE_CLOSED);
  if (!found.doctorIds.includes(input.doctorId)) throw new ApiError("ابتدا این پزشک را به پرونده اضافه کنید.");
  if (input.type !== "video" && input.type !== "voice") throw new ApiError("نوع تماس را انتخاب کنید.");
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
 * `demo` skips the clock so the room can be seen without waiting for the slot; the server has no such option.
 */
export async function joinCall(id: string, options: { demo?: boolean } = {}): Promise<Appointment> {
  const db = read();
  const actor = me(db);
  const a = db.appointments.find((x) => x.id === id && (x.patientId === actor.id || x.doctorId === actor.id));
  if (!a) throw new ApiError("این نوبت برای شما نیست.");
  if (a.status === "cancelled") throw new ApiError("این نوبت لغو شده است.");
  const side = a.patientId === actor.id ? "patient" : "doctor";
  if (!options.demo && a.status === "booked") {
    const phase = appointmentPhase(a);
    if (phase === "upcoming") throw new ApiError(`اتاق تماس ${toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از زمان نوبت باز می‌شود.`);
    if (phase !== "open" && !a.joined?.[side]) throw new ApiError(`مهلت ${toFa(LATE_WINDOW_MINUTES)} دقیقه‌ای ورود به این تماس گذشته است.`);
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

export async function uploadFile(patientId: string, file: File, kind: FileKind, caseId?: string): Promise<MediaFile> {
  const db = read();
  const actor = requireAccess(db, patientId, true);
  if (file.size > MAX_FILE_BYTES) throw new ApiError(`حجم «${file.name}» بیشتر از ${toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت است.`);
  if (file.size === 0) throw new ApiError(`فایل «${file.name}» خالی است.`);
  if (caseId && !db.cases.some((c) => c.id === caseId && c.patientId === patientId)) throw new ApiError("پروندهٔ انتخاب‌شده از این بیمار نیست.");
  const meta: MediaFile = { id: newId(), patientId, caseId, name: file.name, mime: file.type || "application/octet-stream", size: file.size, kind, uploadedAt: new Date().toISOString(), uploadedBy: displayName(actor), uploadedById: actor.id };
  try {
    await putBlob(meta.id, file);
  } catch {
    throw new ApiError("ذخیرهٔ فایل در این مرورگر انجام نشد.");
  }
  // read again: other writes may have happened while the file was being stored
  const fresh = read();
  fresh.files.push(meta);
  record(fresh, actor, `فایل «${meta.name}» را بارگذاری کرد`, patientId);
  write(fresh);
  return meta;
}

export async function getFileBlob(fileId: string): Promise<Blob | null> {
  const db = read();
  const meta = db.files.find((f) => f.id === fileId);
  if (!meta) return null;
  requireAccess(db, meta.patientId);
  return (await getBlob(fileId)) ?? null;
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
  await deleteBlob(fileId).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Payments (recorded by staff; nothing is paid inside the app)        */
/* ------------------------------------------------------------------ */

export async function listPayments(patientId: string): Promise<Payment[]> {
  const db = read();
  // money is between the patient and the clinic's office; doctors do not see it
  if (requireAccess(db, patientId).role === "doctor") throw new ApiError("پرداخت‌های بیمار را مشاور و مدیر کلینیک می‌بینند.");
  return db.payments.filter((p) => p.patientId === patientId).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
}

export async function addPayment(patientId: string, input: { amount: number; description: string; method: string; caseId?: string }): Promise<Payment> {
  const db = read();
  const actor = requireCoordinator(db, patientId);
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new ApiError("مبلغ را به تومان و بزرگ‌تر از صفر وارد کنید.");
  if (!input.description.trim()) throw new ApiError("بنویسید این پرداخت بابت چیست.");
  if (input.caseId && !db.cases.some((c) => c.id === input.caseId && c.patientId === patientId)) throw new ApiError("پروندهٔ انتخاب‌شده از این بیمار نیست.");
  const payment: Payment = { id: newId(), patientId, caseId: input.caseId, amount: Math.round(input.amount), description: input.description.trim(), method: input.method, paidAt: new Date().toISOString(), recordedBy: displayName(actor) };
  db.payments.push(payment);
  record(db, actor, `پرداخت ${formatToman(payment.amount)} را بابت «${payment.description}» ثبت کرد`, patientId);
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
  record(db, actor, `پرداخت ${formatToman(p.amount)} را از سوابق حذف کرد`, p.patientId);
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
    if (!time.test(h.from) || !time.test(h.to) || !Number.isInteger(h.day) || h.day < 0 || h.day > 6) throw new ApiError("ساعت کاری را با ساعت کامل یا نیم‌ساعت وارد کنید، مانند ۱۰:۰۰ یا ۱۰:۳۰.");
    if (minutesOf(h.to) - minutesOf(h.from) < SLOT_MINUTES) throw new ApiError("پایان هر بازه باید دست‌کم ۳۰ دقیقه پس از شروع آن باشد.");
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

export function referralStatus(r: Referral): ReferralStatus {
  if (r.cancelledAt) return "cancelled";
  if (r.closedAt) return "closed";
  if (r.colleague === "declined" || r.patient === "declined") return "declined";
  return r.colleague === "accepted" && r.patient === "accepted" ? "active" : "pending";
}

export async function listReferrals(patientId: string): Promise<Referral[]> {
  const db = read();
  requireAccess(db, patientId);
  return db.referrals.filter((r) => r.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** What an invited colleague sees before they have access to the patient's file. */
export interface Invitation {
  referral: Referral;
  patientName: string;
  patientAge: number | null;
  caseTitle: string;
  complaint: string;
  from: string;
}

/** Referrals sent to the signed-in doctor. */
export async function listInvitations(): Promise<Invitation[]> {
  const db = read();
  const actor = requireDoctor(db);
  return db.referrals
    // a declined invitation leaves the list: the colleague has no business with that patient
    .filter((r) => r.toDoctorId === actor.id && !["cancelled", "declined"].includes(referralStatus(r)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((referral) => {
      const patient = db.users.find((u) => u.id === referral.patientId);
      const c = db.cases.find((x) => x.id === referral.caseId);
      const born = patient?.birthDate ? new Date(patient.birthDate) : null;
      const age = born ? Math.floor((Date.now() - born.getTime()) / (365.25 * 86_400_000)) : null;
      return { referral, patientName: displayName(patient), patientAge: age, caseTitle: c?.title ?? "", complaint: c?.complaint.text ?? "", from: displayName(db.users.find((u) => u.id === referral.fromDoctorId)) };
    });
}

export async function createReferral(input: { caseId: string; toDoctorId: string; teeth: number[]; note: string }): Promise<Referral> {
  await delay();
  const db = read();
  const actor = requireDoctor(db);
  const c = db.cases.find((x) => x.id === input.caseId);
  if (!c || !c.doctorIds.includes(actor.id)) throw new ApiError("فقط پزشکان همین پرونده می‌توانند ارجاع بدهند.");
  if (c.closedAt) throw new ApiError(CASE_CLOSED);
  const target = db.users.find((u) => u.id === input.toDoctorId && u.role === "doctor" && !u.disabledAt);
  if (!target) throw new ApiError("همکار موردنظر را انتخاب کنید.");
  if (c.doctorIds.includes(target.id)) throw new ApiError("این همکار هم‌اکنون در تیم درمان پرونده است.");
  if (db.referrals.some((r) => r.caseId === c.id && r.toDoctorId === target.id && referralStatus(r) === "pending")) throw new ApiError("برای این همکار یک ارجاع در انتظار پاسخ وجود دارد.");
  const note = input.note.trim();
  if (!note && input.teeth.length === 0) throw new ApiError("بنویسید از همکار خود چه می‌خواهید، یا دندان‌های موردنظر را مشخص کنید.");
  const teeth = [...new Set(input.teeth)].filter((t) => toothByFdi(t)).sort((a, b) => a - b);
  const referral: Referral = { id: newId(), caseId: c.id, patientId: c.patientId, fromDoctorId: actor.id, toDoctorId: target.id, teeth, note, createdAt: new Date().toISOString(), colleague: "pending", patient: "pending" };
  db.referrals.push(referral);
  record(db, actor, `پروندهٔ «${c.title}» را به ${displayName(target)} ارجاع داد`, c.patientId);
  notify(db, actor, [target.id], `${displayName(actor)} پروندهٔ «${c.title}» را برای بررسی به شما ارجاع داد.`, undefined, "/doctor");
  notify(db, actor, [consultantOf(db, c.patientId)], `${displayName(actor)} پروندهٔ ${nameOf(db, c.patientId)} را به ${displayName(target)} ارجاع داد. پاسخ از طرف بیمار با شماست.`, c.patientId);
  notify(db, actor, [c.patientId], `${displayName(actor)} پروندهٔ شما را برای بررسی به ${displayName(target)} ارجاع داد.`, c.patientId);
  write(db);
  return referral;
}

/**
 * Accept or decline a referral. The invited colleague answers for themselves; for the patient,
 * in the beta, their consultant answers. Once both have accepted, the colleague joins the case.
 */
export async function answerReferral(id: string, accept: boolean): Promise<Referral> {
  const db = read();
  const actor = me(db);
  const r = db.referrals.find((x) => x.id === id);
  if (!r) throw new ApiError("ارجاع پیدا نشد.");
  if (referralStatus(r) !== "pending") throw new ApiError("این ارجاع دیگر در انتظار پاسخ نیست.");
  const answer: Answer = accept ? "accepted" : "declined";
  const c = db.cases.find((x) => x.id === r.caseId);
  const colleague = db.users.find((u) => u.id === r.toDoctorId);
  // an answer, once given, stands; the referring doctor can withdraw the referral and send a new one
  const ANSWERED = "پاسخ این ارجاع قبلاً ثبت شده است.";
  if (actor.id === r.toDoctorId) {
    if (r.colleague !== "pending") throw new ApiError(ANSWERED);
    r.colleague = answer;
  } else if ((actor.role === "consultant" || actor.role === "admin") && canAccess(db, actor, r.patientId)) {
    if (r.patient !== "pending") throw new ApiError(ANSWERED);
    r.patient = answer;
    r.patientAnsweredBy = displayName(actor);
  } else {
    throw new ApiError("پاسخ به این ارجاع با شما نیست.");
  }
  if (referralStatus(r) === "active") {
    // the colleague joins only a case that is still open, at the request of a doctor who is still on it
    if (!c || c.closedAt || !c.doctorIds.includes(r.fromDoctorId) || !colleague || colleague.disabledAt) throw new ApiError("این ارجاع دیگر قابل انجام نیست: پرونده بسته شده، یا پزشک ارجاع‌دهنده یا همکار دیگر در دسترس نیستند.");
    if (!c.doctorIds.includes(r.toDoctorId)) c.doctorIds.push(r.toDoctorId);
    notify(db, actor, [r.toDoctorId], `ارجاع پروندهٔ «${c.title}» (${nameOf(db, r.patientId)}) پذیرفته شد و به تیم درمان اضافه شدید.`, r.patientId);
    notify(db, actor, [r.patientId], `${displayName(colleague)} به تیم درمان پروندهٔ «${c.title}» اضافه شد.`, r.patientId);
  }
  notify(db, actor, [r.fromDoctorId], actor.id === r.toDoctorId ? `${displayName(actor)} ارجاع شما برای ${nameOf(db, r.patientId)} را ${accept ? "پذیرفت" : "نپذیرفت"}.` : `ارجاع شما برای ${nameOf(db, r.patientId)} از طرف بیمار ${accept ? "پذیرفته" : "رد"} شد.`, r.patientId);
  record(db, actor, actor.id === r.toDoctorId ? `ارجاع همکار را ${accept ? "پذیرفت" : "نپذیرفت"}` : `از طرف بیمار، ارجاع به ${displayName(db.users.find((u) => u.id === r.toDoctorId))} را ${accept ? "پذیرفت" : "رد کرد"}`, r.patientId);
  write(db);
  return r;
}

/** The referring doctor may withdraw a referral that is still waiting. */
export async function cancelReferral(id: string): Promise<void> {
  const db = read();
  const actor = me(db);
  const r = db.referrals.find((x) => x.id === id);
  if (!r) return;
  if (r.fromDoctorId !== actor.id && actor.role !== "admin") throw new ApiError("فقط پزشک ارجاع‌دهنده می‌تواند آن را پس بگیرد.");
  if (referralStatus(r) !== "pending") throw new ApiError("این ارجاع دیگر در انتظار پاسخ نیست.");
  r.cancelledAt = new Date().toISOString();
  record(db, actor, "ارجاع خود را پس گرفت", r.patientId);
  write(db);
}

/** The colleague's review is done: the highlighted teeth leave the chart. The colleague stays on the care team. */
export async function closeReferral(id: string): Promise<void> {
  const db = read();
  const actor = me(db);
  const r = db.referrals.find((x) => x.id === id);
  if (!r) return;
  const coordinator = (actor.role === "consultant" || actor.role === "admin") && canAccess(db, actor, r.patientId);
  if (actor.id !== r.fromDoctorId && actor.id !== r.toDoctorId && !coordinator) throw new ApiError("پایان بررسی را پزشک ارجاع‌دهنده، همکار او یا مشاور بیمار ثبت می‌کند.");
  if (referralStatus(r) !== "active") throw new ApiError("این ارجاع در جریان نیست.");
  r.closedAt = new Date().toISOString();
  record(db, actor, `بررسی ارجاع‌شده به ${nameOf(db, r.toDoctorId)} را پایان‌یافته ثبت کرد`, r.patientId);
  notify(db, actor, [r.fromDoctorId, r.toDoctorId], `بررسی ارجاع‌شده برای ${nameOf(db, r.patientId)} پایان‌یافته ثبت شد.`, r.patientId);
  write(db);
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
  if (!c) throw new ApiError("پرونده پیدا نشد.");
  if (actor.role !== "doctor" || c.leadDoctorId !== actor.id) throw new ApiError("طرح درمان را پزشک اصلی پرونده می‌نویسد.");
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
  fdi?: number;
  surfaces?: Surface[];
  price: number;
  note?: string;
}

export async function addPlanItem(caseId: string, input: PlanItemInput): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  const treatment = catalogOf(db).find((t) => t.id === input.treatment && t.active);
  if (!treatment) throw new ApiError("نوع درمان را انتخاب کنید.");
  const title = input.title?.trim() || (treatment.id === "other" ? "" : treatment.label);
  if (!title) throw new ApiError("عنوان درمان را بنویسید.");
  if (treatment.tooth && !input.fdi) throw new ApiError("دندان این درمان را مشخص کنید.");
  if (input.fdi && !toothByFdi(input.fdi)) throw new ApiError("شمارهٔ دندان درست نیست.");
  if (!Number.isFinite(input.price) || input.price < 0) throw new ApiError("هزینه را به تومان وارد کنید.");
  plan.items.push({ id: newId(), treatment: treatment.id, title, fdi: input.fdi || undefined, surfaces: input.fdi && input.surfaces?.length ? input.surfaces : undefined, price: Math.round(input.price), status: "proposed", note: input.note?.trim() || undefined });
  record(db, me(db), `«${title}» را به طرح درمان افزود`, plan.patientId);
  write(db);
  return plan;
}

export async function removePlanItem(caseId: string, itemId: string): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  const gone = plan.items.find((i) => i.id === itemId);
  plan.items = plan.items.filter((i) => i.id !== itemId);
  if (gone) record(db, me(db), `«${gone.title}» را از طرح درمان حذف کرد`, plan.patientId);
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
  if (plan.summary !== summary.trim()) record(db, me(db), "توضیح طرح درمان را تغییر داد", plan.patientId);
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
  const custom = db.catalog.custom.map((c) => ({ ...c, state: undefined, custom: true }));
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
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (firstName.length < 2 || lastName.length < 2) throw new ApiError("نام و نام خانوادگی را کامل وارد کنید.");
  const mobile = normalizeMobile(input.mobile);
  if (!mobile) throw new ApiError("شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.");
  if (db.users.some((u) => u.mobile === mobile && u.id !== selfId)) throw new ApiError("این شماره موبایل برای شخص دیگری ثبت شده است.");
  if (role !== "doctor") return { firstName, lastName, mobile };
  const specialty = input.specialty?.trim() ?? "";
  if (!specialty) throw new ApiError("تخصص پزشک را بنویسید.");
  if (input.fee === undefined || !Number.isFinite(input.fee) || input.fee < 0) throw new ApiError("هزینهٔ مشاورهٔ پزشک را به تومان وارد کنید.");
  return { firstName, lastName, mobile, specialty, fee: Math.round(input.fee) };
}

const ROLE_NAME: Record<Role, string> = { admin: "مدیر", consultant: "مشاور", doctor: "پزشک", patient: "بیمار" };

/** Add a person. Staff can log in straight away; a patient completes their details on first login. */
export async function createUser(role: Role, input: UserInput): Promise<User> {
  await delay();
  const db = read();
  const actor = requireAdmin(db);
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
      // their patients go back to the queue for another consultant, or for the admin to hand over
      for (const patient of db.users.filter((u) => u.role === "patient" && u.consultantId === user.id)) {
        patient.consultantId = undefined;
        patient.claimedAt = undefined;
        patient.queuedAt = new Date().toISOString();
        record(db, actor, `بیمار را به صف انتظار برگرداند، چون حساب ${displayName(user)} غیرفعال شد`, patient.id);
        notify(db, actor, [patient.id], "مشاور شما تغییر می‌کند. مشاور تازهٔ کلینیک به‌زودی با شما تماس می‌گیرد.", undefined, "/home");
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

/** Give a patient to a consultant, from the queue or from another consultant. */
export async function assignConsultant(patientId: string, consultantId: string): Promise<User> {
  const db = read();
  const actor = requireAdmin(db);
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  if (!patient) throw new ApiError("بیمار پیدا نشد.");
  const consultant = db.users.find((u) => u.id === consultantId && u.role === "consultant" && !u.disabledAt);
  if (!consultant) throw new ApiError("یک مشاور فعال را انتخاب کنید.");
  if (patient.consultantId === consultant.id) return patient;
  const before = db.users.find((u) => u.id === patient.consultantId);
  patient.consultantId = consultant.id;
  patient.claimedAt = patient.claimedAt ?? new Date().toISOString();
  // the earlier consultant's conversation comes along as history, not as unread messages
  if (db.messages.some((m) => m.patientId === patient.id && m.peer === "consultant")) db.reads[`${consultant.id}|${threadKey(patient.id, "consultant")}`] = new Date().toISOString();
  notify(db, actor, [patient.id], `${displayName(consultant)} مشاور شما شد.`, undefined, "/messages");
  notify(db, actor, [consultant.id], `بیمار ${displayName(patient)} به شما واگذار شد.`, patient.id);
  record(db, actor, before ? `بیمار را از ${displayName(before)} به ${displayName(consultant)} منتقل کرد` : `بیمار را به ${displayName(consultant)} واگذار کرد`, patient.id);
  write(db);
  return patient;
}

/** The whole clinic at a glance. */
export interface Overview {
  patients: number;
  /** patients waiting for a consultant, longest wait first */
  queue: User[];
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
    queue: patients.filter((u) => u.profileCompletedAt && !u.consultantId && !u.disabledAt).sort((a, b) => (a.queuedAt ?? "").localeCompare(b.queuedAt ?? "")),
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
  db.clinic = { phone: input.phone.trim(), address: input.address.trim(), licence: input.licence.trim(), hours: input.hours.trim() };
  record(db, actor, "اطلاعات تماس کلینیک را ویرایش کرد");
  write(db);
  return db.clinic;
}

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

export const MAX_MESSAGE_LENGTH = 2000;

const threadKey = (patientId: string, peer: string) => `${patientId}:${peer}`;
const inThread = (patientId: string, peer: string) => (m: Message) => m.patientId === patientId && m.peer === peer;

/**
 * The conversations a patient has: one with their consultant, from the moment a consultant takes them on,
 * and one with each doctor they have an appointment with. A conversation stays once it has messages.
 */
function peersOf(db: Db, patient: User): string[] {
  const peers = new Set<string>();
  if (patient.consultantId) peers.add("consultant");
  for (const a of db.appointments) if (a.patientId === patient.id && a.status !== "cancelled") peers.add(a.doctorId);
  for (const m of db.messages) if (m.patientId === patient.id) peers.add(m.peer);
  return [...peers];
}

/**
 * What a person may do with a conversation. The patient and the staff member they talk to write;
 * the patient's consultant reads the conversations with doctors; an admin reads all of them.
 */
function describeThread(db: Db, actor: User, patient: User, peer: string): Thread | null {
  if (!canAccess(db, actor, patient.id) || !peersOf(db, patient).includes(peer)) return null;
  const kind = peer === "consultant" ? "consultant" : "doctor";
  const staff = db.users.find((u) => u.id === (kind === "consultant" ? patient.consultantId : peer));
  const isPatient = actor.id === patient.id;
  const isStaffSide = !!staff && actor.id === staff.id;
  if (actor.role === "doctor" && !isStaffSide) return null;
  const participant = isPatient || isStaffSide;
  const staffName = staff ? displayName(staff) : kind === "consultant" ? "مشاور" : "پزشک";
  const staffRole = kind === "consultant" ? "مشاور" : staff?.specialty || "پزشک";

  let closed: string | undefined;
  if (!staff) closed = "هنوز مشاوری برای این بیمار تعیین نشده است.";
  else if (staff.disabledAt) closed = `${staffName} دیگر در کلینیک فعال نیست و این گفت‌وگو بسته شده است.`;
  else if (patient.disabledAt) closed = "حساب این بیمار غیرفعال است.";
  else if (kind === "doctor" && !db.cases.some((c) => c.patientId === patient.id && c.doctorIds.includes(peer))) closed = `${staffName} دیگر در تیم درمان این بیمار نیست و این گفت‌وگو بسته شده است.`;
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
    subtitle: isPatient ? (kind === "consultant" ? "مشاور شما" : staffRole) : isStaffSide ? "بیمار" : `${staffRole}، گفت‌وگو با ${displayName(patient)}`,
    counterpartId: isPatient ? staff?.id : isStaffSide ? patient.id : undefined,
    participant,
    canWrite: participant && !closed,
    closed,
    visibleTo: kind === "consultant" ? "مدیر کلینیک نیز می‌تواند این گفت‌وگو را ببیند." : "مشاور بیمار و مدیر کلینیک نیز می‌توانند این گفت‌وگو را ببینند.",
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
export async function sendMessage(patientId: string, peer: string, input: { text: string; file?: File | null }): Promise<Message> {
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
    const mime = file.type || "application/octet-stream";
    meta = { id: newId(), patientId, name: file.name, mime, size: file.size, kind: mime.startsWith("image/") ? "photo" : "document", uploadedAt: new Date().toISOString(), uploadedBy: displayName(actor), uploadedById: actor.id };
    try {
      await putBlob(meta.id, file);
    } catch {
      throw new ApiError("ذخیرهٔ فایل در این مرورگر انجام نشد.");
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
  requireAccess(db, patientId);
  return db.log.filter((a) => a.patientId === patientId).reverse();
}

/* ------------------------------------------------------------------ */
/* Derived status                                                      */
/* ------------------------------------------------------------------ */

export type CaseStatus = "preparing" | "awaiting_booking" | "booked" | "awaiting_plan" | "plan_ready" | "closed";

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  preparing: "در حال تکمیل پرونده",
  awaiting_booking: "در انتظار رزرو نوبت",
  booked: "نوبت رزرو شده",
  awaiting_plan: "در انتظار طرح درمان",
  plan_ready: "طرح درمان آماده است",
  closed: "بسته‌شده",
};

/**
 * Where an appointment stands right now.
 * upcoming: booked, the call room is not open yet. open: the room can be entered (from a few minutes
 * before the start until the lateness allowance ends, and until the end of the slot once both are in).
 * held: both sides entered and the slot is over; the doctor's summary is awaited.
 * missed: the allowance passed and at least one side never entered.
 */
export type AppointmentPhase = "upcoming" | "open" | "held" | "missed" | "completed" | "cancelled";

export function appointmentPhase(a: Appointment, now = Date.now()): AppointmentPhase {
  if (a.status !== "booked") return a.status;
  const start = new Date(a.start).getTime();
  if (now < start - CALL_OPENS_MINUTES_BEFORE * 60_000) return "upcoming";
  if (now <= start + LATE_WINDOW_MINUTES * 60_000) return "open";
  if (!a.joined?.patient || !a.joined?.doctor) return "missed";
  return now <= start + SLOT_MS ? "open" : "held";
}

export const PHASE_LABEL: Record<AppointmentPhase, string> = {
  upcoming: "رزرو شده",
  open: "اتاق تماس باز است",
  held: "برگزار شد، در انتظار ثبت نتیجه",
  missed: "برگزار نشد",
  completed: "انجام شد",
  cancelled: "لغو شد",
};

/** Appointments still ahead or under way. */
export function upcoming(appointments: Appointment[]): Appointment[] {
  const now = Date.now();
  return appointments.filter((a) => ["upcoming", "open"].includes(appointmentPhase(a, now)));
}

export function caseStatus(c: Case, appointments: Appointment[], plans: TreatmentPlan[] = []): CaseStatus {
  if (c.closedAt) return "closed";
  if (c.doctorIds.length === 0) return "preparing";
  if (upcoming(appointments).some((a) => a.caseId === c.id)) return "booked";
  if (plans.some((p) => p.caseId === c.id && p.submittedAt)) return "plan_ready";
  return appointments.some((a) => a.caseId === c.id && a.status === "completed") ? "awaiting_plan" : "awaiting_booking";
}
