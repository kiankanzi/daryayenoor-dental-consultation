import type { SmsKind } from "./core";

// The text messages the clinic sends, for setting them up in sms.ir.
//
// sms.ir sends a message only through a template the clinic has written and sms.ir has approved.
// Each message below is one template: write its text in the sms.ir panel (Persian, with the
// parameters between # signs as shown), wait for approval, then put the template's number on the
// server in the setting named here. A message whose setting is empty is simply not sent.

export interface SmsTemplate {
  /** the server setting that holds the sms.ir template number */
  env: string;
  /** what the message is about, for the admin's list */
  label: string;
  /** who receives it */
  to: string;
  /** the suggested template text, with its parameters */
  text: string;
  params: string[];
}

/** The login code: sent at once, never kept. */
export const OTP_TEMPLATE: SmsTemplate = {
  env: "SMSIR_TEMPLATE_ID",
  label: "کد ورود",
  to: "هر کسی که وارد می‌شود",
  text: "کد ورود شما به پنل مشاورهٔ دریای نور: #CODE#",
  params: ["CODE"],
};

export const SMS_TEMPLATES: Record<SmsKind, SmsTemplate> = {
  claimed: {
    env: "SMSIR_TEMPLATE_CLAIMED",
    label: "پذیرش بیمار توسط اکانت منیجر",
    to: "بیمار",
    text: "#NAME# عزیز، #MANAGER# اکانت منیجر شما در کلینیک دریای نور شد و به‌زودی با شما تماس می‌گیرد.",
    params: ["NAME", "MANAGER"],
  },
  unlocked: {
    env: "SMSIR_TEMPLATE_UNLOCKED",
    label: "دسترسی کامل به پنل",
    to: "بیمار",
    text: "#NAME# عزیز، دسترسی کامل به پنل مشاورهٔ دریای نور برای شما فعال شد. اکنون نمودار دندان، تاریخچه و مدارک خود را می‌بینید.",
    params: ["NAME"],
  },
  "booked-patient": {
    env: "SMSIR_TEMPLATE_BOOKED_PATIENT",
    label: "رزرو نوبت (به بیمار)",
    to: "بیمار",
    text: "#NAME# عزیز، نوبت مشاورهٔ آنلاین شما با #DOCTOR# برای #DATE# ساعت #TIME# ثبت شد. کلینیک دریای نور",
    params: ["NAME", "DOCTOR", "DATE", "TIME"],
  },
  "booked-doctor": {
    env: "SMSIR_TEMPLATE_BOOKED_DOCTOR",
    label: "رزرو نوبت (به پزشک)",
    to: "پزشک",
    text: "نوبت مشاورهٔ آنلاین تازه: #PATIENT#، #DATE# ساعت #TIME#. پنل پزشک دریای نور",
    params: ["PATIENT", "DATE", "TIME"],
  },
  "reminder-patient": {
    env: "SMSIR_TEMPLATE_REMINDER_PATIENT",
    label: "یادآوری نوبت، یک ساعت پیش از تماس (به بیمار)",
    to: "بیمار",
    text: "#NAME# عزیز، یادآوری: تماس مشاورهٔ آنلاین شما با #DOCTOR# ساعت #TIME# آغاز می‌شود. چند دقیقه پیش از آن از پنل خود وارد اتاق تماس شوید. کلینیک دریای نور",
    params: ["NAME", "DOCTOR", "TIME"],
  },
  "reminder-doctor": {
    env: "SMSIR_TEMPLATE_REMINDER_DOCTOR",
    label: "یادآوری نوبت، یک ساعت پیش از تماس (به پزشک)",
    to: "پزشک",
    text: "یادآوری: تماس مشاورهٔ آنلاین با #PATIENT# ساعت #TIME# آغاز می‌شود. پنل پزشک دریای نور",
    params: ["PATIENT", "TIME"],
  },
  result: {
    env: "SMSIR_TEMPLATE_RESULT",
    label: "تشخیص یا طرح درمان تازه",
    to: "بیمار",
    text: "#NAME# عزیز، #KIND# پزشک برای مشاورهٔ شما ثبت شد. برای دیدن آن وارد پنل خود شوید. کلینیک دریای نور",
    params: ["NAME", "KIND"],
  },
  late: {
    env: "SMSIR_TEMPLATE_LATE",
    label: "پوزش برای تأخیر در پذیرش (پس از ۳۰ دقیقه)",
    to: "بیمار",
    text: "#NAME# عزیز، از انتظار شما پوزش می‌خواهیم. اکانت منیجرهای کلینیک دریای نور به‌زودی با شما تماس می‌گیرند.",
    params: ["NAME"],
  },
  queue: {
    env: "SMSIR_TEMPLATE_QUEUE",
    label: "بیمار تازه در صف انتظار",
    to: "همهٔ اکانت منیجرها",
    text: "بیمار تازه در صف انتظار: #PATIENT#. لطفاً از پنل اکانت منیجر دریای نور او را بپذیرید.",
    params: ["PATIENT"],
  },
  "new-patient": {
    env: "SMSIR_TEMPLATE_NEW_PATIENT",
    label: "بیمار تازه در پنل پزشک",
    to: "پزشک",
    text: "بیمار #PATIENT# به پنل پزشک شما در دریای نور اضافه شد.",
    params: ["PATIENT"],
  },
  referral: {
    env: "SMSIR_TEMPLATE_REFERRAL",
    label: "ارجاع به پزشک",
    to: "پزشکی که به او ارجاع شده",
    text: "#DOCTOR# مشاورهٔ بیمار #PATIENT# را به شما ارجاع داد. پرونده در پنل پزشک دریای نور در دسترس شماست.",
    params: ["DOCTOR", "PATIENT"],
  },
  survey: {
    env: "SMSIR_TEMPLATE_SURVEY",
    label: "نظرسنجی پس از پایان مشاوره",
    to: "بیمار",
    text: "#NAME# عزیز، مشاورهٔ شما در کلینیک دریای نور به پایان رسید. لطفاً در نظرسنجی کوتاه آن در پنل خود شرکت کنید.",
    params: ["NAME"],
  },
};
