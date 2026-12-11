import * as jalaali from "jalaali-js";

const FA = "۰۱۲۳۴۵۶۷۸۹";

/** Latin digits to Persian digits. */
export function toFa(value: string | number): string {
  return String(value).replace(/\d/g, (d) => FA[Number(d)]);
}

/** Persian and Arabic digits to Latin digits. */
export function toEn(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** The clinic's clock is Iran Standard Time (UTC+3:30 all year). Dates and times are shown and booked in it, wherever the reader is. */
const CLINIC_OFFSET_MINUTES = 210;

/** A date whose UTC fields read as the clinic's wall clock. */
function clinic(d: Date): Date {
  return new Date(d.getTime() + CLINIC_OFFSET_MINUTES * 60_000);
}

/** The moment that a day (yyyy-mm-dd) and time (HH:MM) on the clinic's clock refer to. */
export function clinicTime(day: string, time = "00:00"): Date {
  return new Date(`${day}T${time}:00+03:30`);
}

/** 0 = Sunday … 6 = Saturday, on the clinic's clock. */
export function clinicWeekday(d: Date): number {
  return clinic(d).getUTCDay();
}

/** A calendar date (yyyy-mm-dd) stays that date; a moment is read on the clinic's clock. */
const dateOrMoment = (iso: string) => (iso.length === 10 ? new Date(`${iso}T00:00:00Z`) : clinic(new Date(iso)));

export const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

/** ISO date (yyyy-mm-dd or full timestamp) to a readable Jalali date such as «۱۹ آذر ۱۴۰۵». */
export function formatJalali(iso: string): string {
  const d = dateOrMoment(iso);
  if (Number.isNaN(d.getTime())) return "";
  const j = jalaali.toJalaali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  return `${toFa(j.jd)} ${JALALI_MONTHS[j.jm - 1]} ${toFa(j.jy)}`;
}

export function jalaliToIso(jy: number, jm: number, jd: number): string | null {
  if (!jalaali.isValidJalaaliDate(jy, jm, jd)) return null;
  const g = jalaali.toGregorian(jy, jm, jd);
  return `${g.gy}-${String(g.gm).padStart(2, "0")}-${String(g.gd).padStart(2, "0")}`;
}

export function currentJalaliYear(): number {
  return jalaliParts(new Date()).jy;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  return jalaali.jalaaliMonthLength(jy, jm);
}

export function ageFromIso(iso: string): number {
  const b = dateOrMoment(iso);
  const now = clinic(new Date());
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  if (now.getUTCMonth() < b.getUTCMonth() || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate())) age--;
  return age;
}

/** A number with Persian digits and the Persian thousands separator: «۲٬۵۰۰٬۰۰۰». */
export function formatAmount(amount: number): string {
  return toFa(amount.toLocaleString("en-US")).replace(/,/g, "٬");
}

/** The digits a person typed into an amount box, whatever digits and separators they used. */
export const amountDigits = (typed: string) => toEn(typed).replace(/\D/g, "");

/** Amount in toman with Persian digits and thousands separators. */
export function formatToman(amount: number): string {
  return `${formatAmount(amount)} تومان`;
}

/** Iranian mobile number in any common spelling to 09xxxxxxxxx, or null when invalid. */
export function normalizeMobile(input: string): string | null {
  let v = toEn(input).replace(/[\s\-()]/g, "");
  if (v.startsWith("+98")) v = "0" + v.slice(3);
  else if (v.startsWith("0098")) v = "0" + v.slice(4);
  else if (v.startsWith("98") && v.length === 12) v = "0" + v.slice(2);
  else if (v.startsWith("9") && v.length === 10) v = "0" + v;
  return /^09\d{9}$/.test(v) ? v : null;
}

export function formatMobile(mobile: string): string {
  return toFa(mobile.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3"));
}

/** Checksum validation of the 10-digit Iranian national ID. */
export function isValidNationalId(input: string): boolean {
  const v = toEn(input).trim();
  if (!/^\d{10}$/.test(v) || /^(\d)\1{9}$/.test(v)) return false;
  const sum = v
    .slice(0, 9)
    .split("")
    .reduce((s, d, i) => s + Number(d) * (10 - i), 0);
  const rem = sum % 11;
  const check = Number(v[9]);
  return rem < 2 ? check === rem : check === 11 - rem;
}

export const WEEKDAYS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

/** Calendar day of a moment on the clinic's clock, as yyyy-mm-dd. */
export function isoDay(d: Date): string {
  return clinic(d).toISOString().slice(0, 10);
}

export function jalaliParts(d: Date): { jy: number; jm: number; jd: number } {
  const c = clinic(d);
  return jalaali.toJalaali(c.getUTCFullYear(), c.getUTCMonth() + 1, c.getUTCDate());
}

export function formatTime(iso: string): string {
  return toFa(clinic(new Date(iso)).toISOString().slice(11, 16));
}

/** «شنبه ۲۲ آذر، ساعت ۱۰:۳۰» */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const j = jalaliParts(d);
  return `${WEEKDAYS[clinicWeekday(d)]} ${toFa(j.jd)} ${JALALI_MONTHS[j.jm - 1]}، ساعت ${formatTime(iso)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${toFa(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${toFa(Math.round(bytes / 1024))} کیلوبایت`;
  return `${toFa((bytes / 1024 / 1024).toFixed(1))} مگابایت`;
}

/** How long ago something happened, in words; older than a day falls back to the date and time. */
export function formatAgo(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "لحظاتی پیش";
  if (minutes < 60) return `${toFa(minutes)} دقیقه پیش`;
  if (minutes < 24 * 60) return `${toFa(Math.floor(minutes / 60))} ساعت پیش`;
  return formatDateTime(iso);
}
