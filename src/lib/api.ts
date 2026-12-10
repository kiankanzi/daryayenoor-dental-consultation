import type { ToothMark } from "./tooth-states";
import { isValidNationalId, normalizeMobile, toEn } from "./format";

// Data layer of the demo build.
//
// Every function here is async and shaped like a server call. In this static demo they read and
// write the browser's localStorage, and the login code is returned to the screen instead of being
// sent by SMS. The server version keeps these signatures and replaces the bodies with HTTP calls
// (sms.ir for the code, PostgreSQL for the data).

export type Role = "patient" | "consultant" | "doctor" | "admin";
export type Gender = "female" | "male";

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
}

export interface ProfileInput {
  firstName: string;
  lastName: string;
  birthDate: string;
  gender: Gender;
  nationalId?: string;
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
}

const KEY = "daryayenoor-demo-v1";
const empty = (): Db => ({ users: [], sessionUserId: null, otp: null, marks: {} });

function read(): Db {
  if (typeof window === "undefined") return empty();
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    return empty();
  }
}

function write(db: Db) {
  window.localStorage.setItem(KEY, JSON.stringify(db));
}

const delay = (ms = 350) => new Promise((r) => setTimeout(r, ms));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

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
  const user = db.users.find((u) => u.id === db.sessionUserId);
  if (!user) throw new ApiError("نشست شما پایان یافته است. دوباره وارد شوید.");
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

export async function getToothMarks(patientId: string): Promise<ToothMark[]> {
  return read().marks[patientId] ?? [];
}

export async function logout(): Promise<void> {
  const db = read();
  db.sessionUserId = null;
  write(db);
}

/** Demo only: forget everything stored in this browser. */
export async function resetDemo(): Promise<void> {
  window.localStorage.removeItem(KEY);
}
