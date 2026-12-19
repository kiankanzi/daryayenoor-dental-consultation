// Fixed vocabularies used when a case is opened.

export const COMPLAINT_TAGS = ["درد", "حساسیت به سرما و گرما", "شکستگی دندان", "دندان ازدست‌رفته", "خون‌ریزی لثه", "تورم", "مسائل زیبایی", "بوی بد دهان", "ارتودنسی", "معاینهٔ دوره‌ای"];

export const DURATIONS = ["کمتر از یک هفته", "یک تا چهار هفته", "یک تا شش ماه", "بیش از شش ماه"];

export const SEVERITIES = [
  ["mild", "خفیف"],
  ["moderate", "متوسط"],
  ["severe", "شدید"],
] as const;
export type Severity = (typeof SEVERITIES)[number][0];

export const GOAL_SUGGESTIONS = ["ایمپلنت به‌جای دندان ازدست‌رفته", "پر کردن موقت جای خالی", "نگه داشتن دندان تا حد امکان", "اصلاح طرح لبخند", "رفع درد در کوتاه‌ترین زمان"];

/** "voice" is a phone call: the doctor rings the patient's number. Only "video" uses the call room. */
export const CALL_TYPES = [
  ["voice", "تماس تلفنی"],
  ["video", "تماس تصویری"],
] as const;
export type CallType = (typeof CALL_TYPES)[number][0];

export const FILE_KINDS = [
  ["photo", "عکس دهان و دندان"],
  ["xray", "رادیوگرافی"],
  ["document", "مدرک"],
] as const;
export type FileKind = (typeof FILE_KINDS)[number][0];
export const FILE_KIND_LABEL = Object.fromEntries(FILE_KINDS) as Record<FileKind, string>;

/** The exact kind of a file, within its broad kind. */
export const FILE_TYPES: Record<FileKind, readonly (readonly [string, string])[]> = {
  photo: [
    ["intraoral", "داخل دهان"],
    ["extraoral", "صورت و لبخند"],
    ["other", "سایر عکس‌ها"],
  ],
  xray: [
    ["opg", "پانورامیک (OPG)"],
    ["periapical", "تک‌دندان (PA)"],
    ["bitewing", "بایت‌وینگ"],
    ["cbct", "سی‌بی‌سی‌تی (CBCT)"],
    ["ceph", "سفالومتری"],
    ["other", "سایر رادیوگرافی‌ها"],
  ],
  document: [
    ["lab", "جواب آزمایش"],
    ["prescription", "نسخه"],
    ["report", "گزارش یا نامهٔ پزشک"],
    ["history", "سابقهٔ پزشکی"],
    ["consent", "رضایت‌نامه"],
    ["insurance", "مدارک بیمه"],
    ["other", "سایر مدارک"],
  ],
};
export const fileTypeLabel = (kind: FileKind, type?: string) => FILE_TYPES[kind]?.find(([id]) => id === type)?.[1];
export const MAX_FILE_TITLE = 120;
export const MAX_FILE_NOTE = 1000;

export const PAYMENT_METHODS = ["کارت به کارت", "کارت‌خوان", "نقدی"];

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** How much one patient may keep in files they sent themselves. */
export const PATIENT_FILES_BYTES = 100 * 1024 * 1024;
/** The longest first or last name. */
export const MAX_NAME_LENGTH = 40;
/** Files travel to and from the server in pieces small enough for any hosting limit on the size of one request. */
export const CHUNK_BYTES = 2 * 1024 * 1024;
/** Length of one visit. */
export const SLOT_MINUTES = 15;
/** How long after the start time a call can still be joined. */
export const LATE_WINDOW_MINUTES = 10;
/** How long before the start time the call room opens. */
export const CALL_OPENS_MINUTES_BEFORE = 5;
/** the patient and the doctor are reminded of a call this long before it starts, by SMS and in the app */
export const REMINDER_MINUTES_BEFORE = 60;
/** How far ahead an appointment can be booked. */
export const BOOKING_DAYS_AHEAD = 14;

/** Shown wherever a part of the patient's panel is still closed. */
export const LOCKED_NOTICE = "دسترسی کامل به پنل پس از تماس اکانت منیجر با شما فعال می‌شود.";
