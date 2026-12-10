import type { ToothMark, Layer } from "./tooth-states";
import type { Surface } from "./teeth";
import type { CallType, FileKind, Severity } from "./case-meta";
import { MAX_FILE_BYTES, SLOT_MINUTES } from "./case-meta";
import { clearBlobs, deleteBlob, getBlob, putBlob } from "./files";
import { isValidNationalId, isoDay, normalizeMobile, toEn } from "./format";
import { TREATMENT_BY_ID } from "./treatments";
import { toothByFdi } from "./teeth";

// Data layer of the demo build.
//
// Every function here is async and shaped like a server call. In this static demo they read and
// write the browser's own storage, and the login code is returned to the screen instead of being
// sent by SMS. The server version keeps these signatures and replaces the bodies with HTTP calls
// (sms.ir for the code, PostgreSQL for the data), where the permission checks below are enforced
// for real.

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
}

export type ReferralStatus = "pending" | "active" | "declined" | "cancelled";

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

export class ApiError extends Error {}

export const OTP_LENGTH = 5;
export const OTP_TTL_SECONDS = 120;
export const OTP_RESEND_SECONDS = 60;
export const CONSULTANT_PROMISE_MINUTES = 30;
const MAX_ATTEMPTS = 5;

interface Db {
  users: User[];
  sessionUserId: string | null;
  otp: { mobile: string; code: string; expiresAt: number; sentAt: number; attempts: number } | null;
  marks: Record<string, ToothMark[]>;
  cases: Case[];
  appointments: Appointment[];
  files: MediaFile[];
  payments: Payment[];
  referrals: Referral[];
  plans: TreatmentPlan[];
}

const KEY = "daryayenoor-demo-v2";
const OLD_KEYS = ["daryayenoor-demo-v1"];
const empty = (): Db => ({ users: [], sessionUserId: null, otp: null, marks: {}, cases: [], appointments: [], files: [], payments: [], referrals: [], plans: [] });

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
  if (!user) throw new ApiError("نشست شما پایان یافته است. دوباره وارد شوید.");
  return user;
}

const isStaff = (u: User) => u.role !== "patient";

/**
 * Patients may read their own record; a consultant only the patients they have accepted;
 * a doctor only patients with a case they are on; admins any.
 */
function canAccess(db: Db, actor: User, patientId: string): boolean {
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
  const now = Date.now();
  if (db.otp && db.otp.mobile === mobile && now - db.otp.sentAt < OTP_RESEND_SECONDS * 1000) {
    const wait = Math.ceil((OTP_RESEND_SECONDS * 1000 - (now - db.otp.sentAt)) / 1000);
    throw new ApiError(`برای دریافت کد جدید ${wait} ثانیهٔ دیگر تلاش کنید.`);
  }
  const code = Array.from(crypto.getRandomValues(new Uint32Array(OTP_LENGTH)), (n) => n % 10).join("");
  db.otp = { mobile, code, sentAt: now, expiresAt: now + OTP_TTL_SECONDS * 1000, attempts: 0 };
  write(db);
  return { mobile, demoCode: code, resendIn: OTP_RESEND_SECONDS };
}

/** Check the code, create the patient account on first login, and start a session. */
export async function verifyOtp(mobile: string, codeInput: string): Promise<User> {
  await delay();
  const db = read();
  const code = toEn(codeInput).trim();
  const otp = db.otp;
  if (!otp || otp.mobile !== mobile) throw new ApiError("ابتدا کد تأیید دریافت کنید.");
  if (Date.now() > otp.expiresAt) throw new ApiError("این کد منقضی شده است. کد جدید دریافت کنید.");
  if (otp.attempts >= MAX_ATTEMPTS) throw new ApiError("تعداد تلاش‌ها بیش از حد مجاز شد. کد جدید دریافت کنید.");
  if (otp.code !== code) {
    otp.attempts++;
    write(db);
    throw new ApiError("کد واردشده درست نیست.");
  }
  let user = db.users.find((u) => u.mobile === mobile);
  if (!user) {
    user = { id: newId(), mobile, role: "patient", createdAt: new Date().toISOString() };
    db.users.push(user);
  }
  db.otp = null;
  db.sessionUserId = user.id;
  write(db);
  return user;
}

export async function getCurrentUser(): Promise<User | null> {
  const db = read();
  return db.users.find((u) => u.id === db.sessionUserId) ?? null;
}

/** Save the basic details and place the patient in the consultant queue. */
export async function completeProfile(input: ProfileInput): Promise<User> {
  await delay();
  const db = read();
  const user = me(db);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (firstName.length < 2 || lastName.length < 2) throw new ApiError("نام و نام خانوادگی را کامل وارد کنید.");
  const nationalId = input.nationalId ? toEn(input.nationalId).trim() : "";
  if (nationalId && !isValidNationalId(nationalId)) throw new ApiError("کد ملی واردشده معتبر نیست.");
  const now = new Date().toISOString();
  Object.assign(user, { firstName, lastName, birthDate: input.birthDate, gender: input.gender, nationalId: nationalId || undefined, profileCompletedAt: now, queuedAt: user.queuedAt ?? now });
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
  return u;
}

export async function listDoctors(): Promise<User[]> {
  const db = read();
  me(db);
  return db.users.filter((u) => u.role === "doctor");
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
  return db.users.filter((u) => u.role === "patient" && u.profileCompletedAt && !u.consultantId).sort((a, b) => (a.queuedAt ?? "").localeCompare(b.queuedAt ?? ""));
}

export async function claimPatient(patientId: string): Promise<User> {
  await delay();
  const db = read();
  const actor = requireConsultant(db);
  const patient = db.users.find((u) => u.id === patientId && u.role === "patient");
  if (!patient) throw new ApiError("بیمار پیدا نشد.");
  if (patient.consultantId && patient.consultantId !== actor.id) throw new ApiError("این بیمار را مشاور دیگری پذیرفته است.");
  patient.consultantId = actor.id;
  patient.claimedAt = patient.claimedAt ?? new Date().toISOString();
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
  write(db);
  return mark;
}

export async function removeToothMark(patientId: string, markId: string): Promise<void> {
  const db = read();
  requireAccess(db, patientId, true);
  db.marks[patientId] = (db.marks[patientId] ?? []).filter((m) => m.id !== markId);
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

/** Open a case. Teeth named in the complaint are also marked on the chart as reported by the patient. */
export async function createCase(patientId: string, input: CaseInput): Promise<Case> {
  await delay();
  const db = read();
  const actor = requireCoordinator(db, patientId);
  const c = input.complaint;
  if (!c.text.trim() && c.tags.length === 0 && c.teeth.length === 0 && !input.goal.fullCheckup) throw new ApiError("مشکل بیمار را با متن، برچسب یا انتخاب دندان مشخص کنید، یا معاینهٔ کامل را انتخاب کنید.");
  const number = db.cases.filter((x) => x.patientId === patientId).length + 1;
  const created: Case = {
    id: newId(),
    patientId,
    title: input.title.trim() || c.tags[0] || (input.goal.fullCheckup ? "معاینهٔ کامل" : `پروندهٔ ${number}`),
    complaint: { ...c, text: c.text.trim() },
    goal: { ...input.goal, text: input.goal.text.trim() },
    doctorIds: input.doctorIds,
    leadDoctorId: input.doctorIds.includes(input.leadDoctorId ?? "") ? input.leadDoctorId : input.doctorIds[0],
    createdAt: new Date().toISOString(),
    createdBy: displayName(actor),
  };
  db.cases.push(created);
  const marks = db.marks[patientId] ?? [];
  for (const fdi of c.teeth) {
    marks.push({ id: newId(), fdi, state: "complaint", layer: "reported", note: c.text.trim() || undefined, caseId: created.id, date: created.createdAt, by: created.createdBy });
  }
  db.marks[patientId] = marks;
  write(db);
  return created;
}

/** Change who is on a case. The lead doctor must be one of them. */
export async function setCaseTeam(caseId: string, doctorIds: string[], leadDoctorId?: string): Promise<Case> {
  const db = read();
  const found = db.cases.find((c) => c.id === caseId);
  if (!found) throw new ApiError("پرونده پیدا نشد.");
  requireCoordinator(db, found.patientId);
  const booked = db.appointments.filter((a) => a.caseId === caseId && a.status === "booked" && new Date(a.start) > new Date()).map((a) => a.doctorId);
  const missing = booked.find((id) => !doctorIds.includes(id));
  if (missing) throw new ApiError("پزشکی که نوبت فعال دارد را نمی‌توان از پرونده حذف کرد. ابتدا نوبت را لغو کنید.");
  found.doctorIds = doctorIds;
  found.leadDoctorId = doctorIds.includes(leadDoctorId ?? "") ? leadDoctorId : doctorIds[0];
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

/** Free 30-minute slots of a doctor on one day (yyyy-mm-dd, local time). */
export async function getAvailableSlots(doctorId: string, day: string): Promise<Slot[]> {
  const db = read();
  me(db);
  return freeSlots(db, doctorId, day);
}

function freeSlots(db: Db, doctorId: string, day: string): Slot[] {
  const doctor = db.users.find((u) => u.id === doctorId && u.role === "doctor");
  const weekday = new Date(`${day}T00:00:00`).getDay();
  const ranges = (doctor?.hours ?? []).filter((h) => h.day === weekday).sort((a, b) => a.from.localeCompare(b.from));
  const taken = new Set(db.appointments.filter((a) => a.doctorId === doctorId && a.status === "booked").map((a) => new Date(a.start).getTime()));
  const out: Slot[] = [];
  for (const range of ranges) {
    for (let m = minutesOf(range.from); m + SLOT_MINUTES <= minutesOf(range.to); m += SLOT_MINUTES) {
      const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      const start = new Date(`${day}T${time}:00`);
      if (start.getTime() <= Date.now() || taken.has(start.getTime())) continue;
      out.push({ start: start.toISOString(), time });
    }
  }
  return out;
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export async function bookAppointment(input: { caseId: string; doctorId: string; start: string; type: CallType }): Promise<Appointment> {
  await delay();
  const db = read();
  const found = db.cases.find((c) => c.id === input.caseId);
  if (!found) throw new ApiError("پرونده پیدا نشد.");
  const actor = requireCoordinator(db, found.patientId);
  if (!found.doctorIds.includes(input.doctorId)) throw new ApiError("ابتدا این پزشک را به پرونده اضافه کنید.");
  const start = new Date(input.start);
  if (!freeSlots(db, input.doctorId, isoDay(start)).some((s) => s.start === start.toISOString())) throw new ApiError("این زمان دیگر در دسترس نیست. زمان دیگری انتخاب کنید.");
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
  write(db);
  return appointment;
}

/** The patient, the doctor of the appointment and the consultant may each cancel. */
export async function cancelAppointment(id: string): Promise<void> {
  const db = read();
  const a = db.appointments.find((x) => x.id === id);
  if (!a) throw new ApiError("نوبت پیدا نشد.");
  const actor = requireAccess(db, a.patientId);
  if (actor.role === "doctor" && a.doctorId !== actor.id) throw new ApiError("فقط نوبت‌های خودتان را می‌توانید لغو کنید.");
  if (a.status !== "booked") throw new ApiError("این نوبت دیگر فعال نیست.");
  a.status = "cancelled";
  a.cancelledBy = displayName(actor);
  write(db);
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
  if (file.size > MAX_FILE_BYTES) throw new ApiError(`حجم «${file.name}» بیشتر از ۱۰ مگابایت است.`);
  if (file.size === 0) throw new ApiError(`فایل «${file.name}» خالی است.`);
  const meta: MediaFile = { id: newId(), patientId, caseId, name: file.name, mime: file.type || "application/octet-stream", size: file.size, kind, uploadedAt: new Date().toISOString(), uploadedBy: displayName(actor) };
  try {
    await putBlob(meta.id, file);
  } catch {
    throw new ApiError("ذخیرهٔ فایل در این مرورگر انجام نشد.");
  }
  // read again: other writes may have happened while the file was being stored
  const fresh = read();
  fresh.files.push(meta);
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
  requireAccess(db, meta.patientId, true);
  db.files = db.files.filter((f) => f.id !== fileId);
  write(db);
  await deleteBlob(fileId).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Payments (recorded by staff; nothing is paid inside the app)        */
/* ------------------------------------------------------------------ */

export async function listPayments(patientId: string): Promise<Payment[]> {
  const db = read();
  requireAccess(db, patientId);
  return db.payments.filter((p) => p.patientId === patientId).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
}

export async function addPayment(patientId: string, input: { amount: number; description: string; method: string; caseId?: string }): Promise<Payment> {
  const db = read();
  const actor = requireCoordinator(db, patientId);
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new ApiError("مبلغ را به تومان و بزرگ‌تر از صفر وارد کنید.");
  if (!input.description.trim()) throw new ApiError("بنویسید این پرداخت بابت چیست.");
  const payment: Payment = { id: newId(), patientId, caseId: input.caseId, amount: Math.round(input.amount), description: input.description.trim(), method: input.method, paidAt: new Date().toISOString(), recordedBy: displayName(actor) };
  db.payments.push(payment);
  write(db);
  return payment;
}

export async function removePayment(id: string): Promise<void> {
  const db = read();
  const p = db.payments.find((x) => x.id === id);
  if (!p) return;
  requireCoordinator(db, p.patientId);
  db.payments = db.payments.filter((x) => x.id !== id);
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
    if (!/^\d\d:\d\d$/.test(h.from) || !/^\d\d:\d\d$/.test(h.to) || h.day < 0 || h.day > 6) throw new ApiError("ساعت کاری واردشده درست نیست.");
    if (minutesOf(h.to) - minutesOf(h.from) < SLOT_MINUTES) throw new ApiError("پایان هر بازه باید دست‌کم ۳۰ دقیقه پس از شروع آن باشد.");
  }
  for (let i = 1; i < clean.length; i++) {
    if (clean[i].day === clean[i - 1].day && clean[i].from < clean[i - 1].to) throw new ApiError("بازه‌های یک روز نباید با هم تداخل داشته باشند.");
  }
  actor.hours = clean;
  write(db);
  return actor;
}

/* ------------------------------------------------------------------ */
/* Referrals to a colleague                                            */
/* ------------------------------------------------------------------ */

export function referralStatus(r: Referral): ReferralStatus {
  if (r.cancelledAt) return "cancelled";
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
    .filter((r) => r.toDoctorId === actor.id && !r.cancelledAt)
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
  const target = db.users.find((u) => u.id === input.toDoctorId && u.role === "doctor");
  if (!target) throw new ApiError("همکار موردنظر را انتخاب کنید.");
  if (c.doctorIds.includes(target.id)) throw new ApiError("این همکار هم‌اکنون در تیم درمان پرونده است.");
  if (db.referrals.some((r) => r.caseId === c.id && r.toDoctorId === target.id && referralStatus(r) === "pending")) throw new ApiError("برای این همکار یک ارجاع در انتظار پاسخ وجود دارد.");
  const note = input.note.trim();
  if (!note && input.teeth.length === 0) throw new ApiError("بنویسید از همکار خود چه می‌خواهید، یا دندان‌های موردنظر را مشخص کنید.");
  const referral: Referral = { id: newId(), caseId: c.id, patientId: c.patientId, fromDoctorId: actor.id, toDoctorId: target.id, teeth: [...input.teeth].sort((a, b) => a - b), note, createdAt: new Date().toISOString(), colleague: "pending", patient: "pending" };
  db.referrals.push(referral);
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
  if (actor.id === r.toDoctorId) {
    r.colleague = answer;
  } else if ((actor.role === "consultant" || actor.role === "admin") && canAccess(db, actor, r.patientId)) {
    r.patient = answer;
    r.patientAnsweredBy = displayName(actor);
  } else {
    throw new ApiError("پاسخ به این ارجاع با شما نیست.");
  }
  if (referralStatus(r) === "active") {
    const c = db.cases.find((x) => x.id === r.caseId);
    if (c && !c.doctorIds.includes(r.toDoctorId)) c.doctorIds.push(r.toDoctorId);
  }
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
  if (c.leadDoctorId !== actor.id) throw new ApiError("طرح درمان را پزشک اصلی پرونده می‌نویسد.");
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
  const treatment = TREATMENT_BY_ID[input.treatment];
  if (!treatment) throw new ApiError("نوع درمان را انتخاب کنید.");
  const title = input.title?.trim() || (treatment.id === "other" ? "" : treatment.label);
  if (!title) throw new ApiError("عنوان درمان را بنویسید.");
  if (treatment.tooth && !input.fdi) throw new ApiError("دندان این درمان را مشخص کنید.");
  if (input.fdi && !toothByFdi(input.fdi)) throw new ApiError("شمارهٔ دندان درست نیست.");
  if (!Number.isFinite(input.price) || input.price < 0) throw new ApiError("هزینه را به تومان وارد کنید.");
  plan.items.push({ id: newId(), treatment: treatment.id, title, fdi: input.fdi || undefined, surfaces: input.fdi && input.surfaces?.length ? input.surfaces : undefined, price: Math.round(input.price), status: "proposed", note: input.note?.trim() || undefined });
  write(db);
  return plan;
}

export async function removePlanItem(caseId: string, itemId: string): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  plan.items = plan.items.filter((i) => i.id !== itemId);
  write(db);
  return plan;
}

/** Move an item between "proposed" and "completed". The chart follows. */
export async function setPlanItemStatus(caseId: string, itemId: string, status: PlanItem["status"]): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
  const item = plan.items.find((i) => i.id === itemId);
  if (!item) throw new ApiError("این مورد در طرح درمان نیست.");
  item.status = status;
  item.completedAt = status === "completed" ? new Date().toISOString() : undefined;
  write(db);
  return plan;
}

export async function setPlanSummary(caseId: string, summary: string): Promise<TreatmentPlan> {
  const db = read();
  const plan = editablePlan(db, caseId);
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
  plan.submittedAt = plan.submittedAt ?? new Date().toISOString();
  write(db);
  return plan;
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

export function upcoming(appointments: Appointment[]): Appointment[] {
  const now = Date.now();
  return appointments.filter((a) => a.status === "booked" && new Date(a.start).getTime() + SLOT_MINUTES * 60_000 > now);
}

export function caseStatus(c: Case, appointments: Appointment[], plans: TreatmentPlan[] = []): CaseStatus {
  if (c.closedAt) return "closed";
  if (c.doctorIds.length === 0) return "preparing";
  if (upcoming(appointments).some((a) => a.caseId === c.id)) return "booked";
  if (plans.some((p) => p.caseId === c.id && p.submittedAt)) return "plan_ready";
  return appointments.some((a) => a.caseId === c.id && a.status === "completed") ? "awaiting_plan" : "awaiting_booking";
}
