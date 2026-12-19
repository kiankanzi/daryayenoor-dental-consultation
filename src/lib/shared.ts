import { CALL_OPENS_MINUTES_BEFORE, LATE_WINDOW_MINUTES, SLOT_MINUTES } from "./case-meta";
import type { Appointment, Case, Referral, TreatmentPlan, User } from "./core";

// The small part of the clinic's rules that the pages use on their own: the error type, a few limits,
// names and the derived statuses. It is kept apart from core.ts so that a page talking to the
// clinic's server does not have to download the whole rule book, which only the browser-only demo
// runs in the browser.

/** A refusal meant for the person using the app; its message is shown as it is. */
export class ApiError extends Error {}

export const OTP_LENGTH = 5;
export const OTP_TTL_SECONDS = 120;
export const OTP_RESEND_SECONDS = 60;
export const CONSULTANT_PROMISE_MINUTES = 30;
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_SURVEY_COMMENT = 1000;

export function displayName(u: Pick<User, "firstName" | "lastName" | "role"> | undefined | null): string {
  if (!u) return "";
  const name = `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim();
  return u.role === "doctor" ? `دکتر ${name}` : name;
}

/* ---- the kind of doctor a patient asks for ---- */

/** The specialties a patient can ask for at sign-up: those of the clinic's active doctors, each once. */
export function specialtiesOf(doctors: User[]): string[] {
  return [...new Set(doctors.filter((d) => d.role === "doctor" && !d.disabledAt).map((d) => d.specialty?.trim()).filter((s): s is string => !!s))];
}

/**
 * The specialty a patient asked for when signing up. Patients who signed up before the choice was a
 * specialty named a doctor instead; that doctor's specialty stands for it.
 */
export function wantedSpecialty(patient: User, doctors: User[] = []): string | undefined {
  return patient.preferredSpecialty ?? doctors.find((d) => d.id === patient.preferredDoctorId)?.specialty;
}

/* ---- referrals to a colleague ---- */

export type ReferralStatus = "waiting" | "answered";

export function referralStatus(r: Referral): ReferralStatus {
  return r.repliedAt ? "answered" : "waiting";
}

export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = { waiting: "در انتظار پاسخ", answered: "پاسخ داده شد" };

/* ---- derived status ---- */

const SLOT_MS = SLOT_MINUTES * 60_000;

export type CaseStatus = "preparing" | "awaiting_booking" | "booked" | "awaiting_diagnosis" | "awaiting_plan" | "plan_ready" | "concluded" | "closed";

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  preparing: "در حال تکمیل مشاوره",
  awaiting_booking: "در انتظار رزرو نوبت",
  booked: "نوبت رزرو شده",
  awaiting_diagnosis: "در انتظار تشخیص پزشک",
  awaiting_plan: "در انتظار طرح درمان",
  plan_ready: "طرح درمان آماده است",
  concluded: "پایان با تشخیص، بدون نیاز به درمان",
  closed: "بسته‌شده",
};

/**
 * Where an appointment stands right now.
 * upcoming: booked, the call room is not open yet. open: the room can be entered (from a few minutes
 * before the start until the lateness allowance ends, and until the end of the slot once both are in).
 * held: both sides entered and the slot is over; the doctor's summary is awaited.
 * missed: the allowance passed and at least one side never entered.
 * A phone call (type "voice") has no room: the doctor rings the patient's own number. It is open from a
 * few minutes before the start to the end of the slot, then waits for the doctor's summary.
 */
export type AppointmentPhase = "upcoming" | "open" | "held" | "missed" | "completed" | "cancelled";

export function appointmentPhase(a: Appointment, now = Date.now()): AppointmentPhase {
  if (a.status !== "booked") return a.status;
  const start = new Date(a.start).getTime();
  if (now < start - CALL_OPENS_MINUTES_BEFORE * 60_000) return "upcoming";
  if (a.type !== "video") return now <= start + SLOT_MS ? "open" : "held";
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

/** The phase's words for this appointment: a phone call has no room to be open. */
export function phaseLabel(a: Appointment, phase: AppointmentPhase): string {
  if (a.type !== "video" && phase === "open") return "زمان تماس است";
  if (a.type !== "video" && phase === "held") return "در انتظار ثبت نتیجه";
  return PHASE_LABEL[phase];
}

/** Where a phone call is made: the doctor rings this number at the appointment's time. */
export const PHONE_CALL_NOTE = "پزشک در زمان نوبت با شمارهٔ موبایل شما تماس می‌گیرد.";

/** Appointments still ahead or under way. */
export function upcoming(appointments: Appointment[]): Appointment[] {
  const now = Date.now();
  return appointments.filter((a) => ["upcoming", "open"].includes(appointmentPhase(a, now)));
}

export function caseStatus(c: Case, appointments: Appointment[], plans: TreatmentPlan[] = []): CaseStatus {
  if (c.closedAt) return c.diagnosis?.noPlan ? "concluded" : "closed";
  if (c.doctorIds.length === 0) return "preparing";
  if (upcoming(appointments).some((a) => a.caseId === c.id)) return "booked";
  if (plans.some((p) => p.caseId === c.id && p.submittedAt)) return "plan_ready";
  if (c.diagnosis) return "awaiting_plan";
  return appointments.some((a) => a.caseId === c.id && a.status === "completed") ? "awaiting_diagnosis" : "awaiting_booking";
}
