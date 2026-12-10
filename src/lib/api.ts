import type { ToothMark, Layer } from "./tooth-states";
import type { Surface } from "./teeth";
import type { CallType, FileKind, Severity } from "./case-meta";
import { MAX_FILE_BYTES, SLOT_MINUTES } from "./case-meta";
import { clearBlobs, deleteBlob, getBlob, putBlob } from "./files";
import { isValidNationalId, isoDay, normalizeMobile, toEn } from "./format";

// Data layer of the demo build.
//
// Every function here is async and shaped like a server call. In this static demo they read and
// write the browser's own storage, and the login code is returned to the screen instead of being
// sent by SMS. The server version keeps these signatures and replaces the bodies with HTTP calls
// (sms.ir for the code, PostgreSQL for the data), where the permission checks below are enforced
// for real.

export type Role = "patient" | "consultant" | "doctor" | "admin";
export type Gender = "female" | "male";

export interface WorkingHours {
  /** weekdays as Date#getDay numbers (Saturday is 6) */
  days: number[];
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
  hours?: WorkingHours;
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
  status: "booked" | "cancelled";
  fee: number;
  createdAt: string;
  createdBy: string;
  cancelledBy?: string;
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
export const DEMO_CONSULTANT_MOBILE = "09120000001";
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
}

const KEY = "daryayenoor-demo-v1";
const empty = (): Db => ({ users: [], sessionUserId: null, otp: null, marks: {}, cases: [], appointments: [], files: [], payments: [] });

// Sample staff so the consultant panel can be tried without an admin panel.
// The family name «نمونه» ("sample") marks them as placeholders, not clinic staff.
function seedStaff(): User[] {
  const at = "2026-01-01T08:00:00.000Z";
  const staff = (id: string, mobile: string, role: Role, firstName: string, extra: Partial<User> = {}): User => ({
    id,
    mobile,
    role,
    firstName,
    lastName: "نمونه",
    createdAt: at,
    profileCompletedAt: at,
    ...extra,
  });
  const week = [6, 0, 1, 2, 3];
  return [
    staff("consultant-1", DEMO_CONSULTANT_MOBILE, "consultant", "مریم"),
    staff("doctor-1", "09120000011", "doctor", "آرش", { specialty: "ترمیمی و زیبایی", fee: 350000, hours: { days: week, from: "10:00", to: "14:00" } }),
    staff("doctor-2", "09120000012", "doctor", "لیلا", { specialty: "درمان ریشه (اندودانتیکس)", fee: 400000, hours: { days: [6, 1, 3], from: "15:00", to: "19:00" } }),
    staff("doctor-3", "09120000013", "doctor", "کامران", { specialty: "جراحی و ایمپلنت", fee: 450000, hours: { days: [0, 2, 4], from: "09:00", to: "13:00" } }),
    staff("doctor-4", "09120000014", "doctor", "نسرین", { specialty: "ارتودنسی", fee: 400000, hours: { days: week, from: "16:00", to: "20:00" } }),
    staff("doctor-5", "09120000015", "doctor", "بهنام", { specialty: "بیماری‌های لثه (پریودانتیکس)", fee: 380000, hours: { days: [6, 0, 2], from: "11:00", to: "15:00" } }),
    staff("doctor-6", "09120000016", "doctor", "شیرین", { specialty: "دندانپزشکی کودکان", fee: 300000, hours: { days: [1, 3, 4], from: "10:00", to: "13:00" } }),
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
    db.users.push(...seedStaff());
    write(db);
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

/** Patients may read their own record; a consultant only the patients they have accepted; doctors and admins any. */
function canAccess(db: Db, actor: User, patientId: string): boolean {
  if (actor.id === patientId) return true;
  if (actor.role === "admin" || actor.role === "doctor") return true;
  if (actor.role === "consultant") return db.users.some((u) => u.id === patientId && u.consultantId === actor.id);
  return false;
}

function requireAccess(db: Db, patientId: string, write = false): User {
  const actor = me(db);
  if (!canAccess(db, actor, patientId)) throw new ApiError("به پروندهٔ این بیمار دسترسی ندارید.");
  // in the beta, patients only view; changes are made by staff on their behalf
  if (write && !isStaff(actor)) throw new ApiError("در این نسخه، تغییرات توسط مشاور شما ثبت می‌شود.");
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

export async function getToothMarks(patientId: string): Promise<ToothMark[]> {
  const db = read();
  requireAccess(db, patientId);
  return db.marks[patientId] ?? [];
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
  const actor = requireAccess(db, patientId, true);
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
  requireAccess(db, found.patientId, true);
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
  if (!doctor?.hours) return [];
  const date = new Date(`${day}T00:00:00`);
  if (!doctor.hours.days.includes(date.getDay())) return [];
  const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const taken = new Set(db.appointments.filter((a) => a.doctorId === doctorId && a.status === "booked").map((a) => new Date(a.start).getTime()));
  const out: Slot[] = [];
  for (let m = minutes(doctor.hours.from); m + SLOT_MINUTES <= minutes(doctor.hours.to); m += SLOT_MINUTES) {
    const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const start = new Date(`${day}T${time}:00`);
    if (start.getTime() <= Date.now() || taken.has(start.getTime())) continue;
    out.push({ start: start.toISOString(), time });
  }
  return out;
}

export async function bookAppointment(input: { caseId: string; doctorId: string; start: string; type: CallType }): Promise<Appointment> {
  await delay();
  const db = read();
  const found = db.cases.find((c) => c.id === input.caseId);
  if (!found) throw new ApiError("پرونده پیدا نشد.");
  const actor = requireAccess(db, found.patientId, true);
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

/** The patient, the doctor and the consultant may each cancel. */
export async function cancelAppointment(id: string): Promise<void> {
  const db = read();
  const a = db.appointments.find((x) => x.id === id);
  if (!a) throw new ApiError("نوبت پیدا نشد.");
  const actor = requireAccess(db, a.patientId);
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
  const actor = requireAccess(db, patientId, true);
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
  requireAccess(db, p.patientId, true);
  db.payments = db.payments.filter((x) => x.id !== id);
  write(db);
}

/* ------------------------------------------------------------------ */
/* Derived status                                                      */
/* ------------------------------------------------------------------ */

export type CaseStatus = "preparing" | "awaiting_booking" | "booked" | "closed";

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  preparing: "در حال تکمیل پرونده",
  awaiting_booking: "در انتظار رزرو نوبت",
  booked: "نوبت رزرو شده",
  closed: "بسته‌شده",
};

export function upcoming(appointments: Appointment[]): Appointment[] {
  const now = Date.now();
  return appointments.filter((a) => a.status === "booked" && new Date(a.start).getTime() + SLOT_MINUTES * 60_000 > now);
}

export function caseStatus(c: Case, appointments: Appointment[]): CaseStatus {
  if (c.closedAt) return "closed";
  if (c.doctorIds.length === 0) return "preparing";
  return upcoming(appointments).some((a) => a.caseId === c.id) ? "booked" : "awaiting_booking";
}
