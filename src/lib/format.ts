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

export const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

/** ISO date (yyyy-mm-dd or full timestamp) to a readable Jalali date such as «۱۹ آذر ۱۴۰۵». */
export function formatJalali(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const j = jalaali.toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${toFa(j.jd)} ${JALALI_MONTHS[j.jm - 1]} ${toFa(j.jy)}`;
}

export function jalaliToIso(jy: number, jm: number, jd: number): string | null {
  if (!jalaali.isValidJalaaliDate(jy, jm, jd)) return null;
  const g = jalaali.toGregorian(jy, jm, jd);
  return `${g.gy}-${String(g.gm).padStart(2, "0")}-${String(g.gd).padStart(2, "0")}`;
}

export function currentJalaliYear(): number {
  const now = new Date();
  return jalaali.toJalaali(now.getFullYear(), now.getMonth() + 1, now.getDate()).jy;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  return jalaali.jalaaliMonthLength(jy, jm);
}

export function ageFromIso(iso: string): number {
  const b = new Date(iso);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
  return age;
}

/** Amount in toman with Persian digits and thousands separators. */
export function formatToman(amount: number): string {
  return `${toFa(amount.toLocaleString("en-US")).replace(/,/g, "٬")} تومان`;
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

/** Local calendar day of a date as yyyy-mm-dd. */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function jalaliParts(d: Date): { jy: number; jm: number; jd: number } {
  return jalaali.toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return toFa(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
}

/** «شنبه ۲۲ آذر، ساعت ۱۰:۳۰» */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const j = jalaliParts(d);
  return `${WEEKDAYS[d.getDay()]} ${toFa(j.jd)} ${JALALI_MONTHS[j.jm - 1]}، ساعت ${formatTime(iso)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${toFa(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${toFa(Math.round(bytes / 1024))} کیلوبایت`;
  return `${toFa((bytes / 1024 / 1024).toFixed(1))} مگابایت`;
}
