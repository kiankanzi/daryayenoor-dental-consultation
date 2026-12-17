import { CONSULTANT_PROMISE_MINUTES } from "@/lib/api";
import { toFa } from "@/lib/format";
import type { TourStep } from "./Tour";

/** Set by the account page to show the walkthrough again on the home page. */
export const TOUR_AGAIN = "daryayenoor-tour-again";

/** The walkthrough of a patient's panel, at their first visit. `locked`: the account manager has not called yet. */
export function patientTour(locked: boolean): TourStep[] {
  const later = locked ? " این بخش پس از تماس اکانت منیجر باز می‌شود." : "";
  return [
    {
      title: "به پنل مشاورهٔ دریای نور خوش آمدید",
      text: "در چند قدم کوتاه بخش‌های پنل خود را می‌بینید. هر وقت خواستید می‌توانید رد شوید.",
    },
    {
      target: '[data-tour="manager"]',
      title: "اکانت منیجر شما",
      text: locked
        ? `یکی از اکانت منیجرهای کلینیک حداکثر تا ${toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه با شما تماس می‌گیرد و مشکل شما را ثبت می‌کند. از همین‌جا می‌توانید برایش پیام بفرستید.`
        : "اکانت منیجر شما پیگیر نوبت‌ها و مدارک شماست؛ هر پرسشی دارید از همین‌جا برایش بنویسید.",
    },
    {
      // the drawing itself, so the explanation sits beside it rather than over it
      target: ['[data-tour="chart"] svg.chart', '[data-tour="chart"]'],
      title: "نمودار دندان‌های شما",
      text:
        "مشکلی که می‌گویید، تشخیص پزشک و درمان‌های پیشنهادی روی دندان‌ها نمایش داده می‌شود. روی هر دندان بزنید تا جزئیات و سوابق آن را ببینید، و نمای بالا یا روبه‌رو را انتخاب کنید." +
        (locked ? " تا پیش از تماس اکانت منیجر، نمونه‌ای می‌بینید که نشان می‌دهد نمودار شما چطور ساخته می‌شود." : ""),
    },
    {
      target: '[data-tour="process"]',
      title: "مسیر مشاوره",
      text: "ببینید در کدام مرحله هستید: از تماس اکانت منیجر تا مشاوره با پزشک و دریافت تشخیص و طرح درمان.",
    },
    {
      target: '[data-tour="nav-/messages"]',
      title: "پیام‌ها",
      text: "گفت‌وگو با اکانت منیجر و پزشک شما. می‌توانید عکس و فایل هم بفرستید.",
    },
    {
      target: '[data-tour="nav-/cases"]',
      title: "تاریخچه",
      text: "مشاوره‌ها، نوبت‌ها، طرح‌های درمان، پرداخت‌ها و نظرسنجی پس از هر مشاوره." + later,
    },
    {
      target: '[data-tour="nav-/documents"]',
      title: "مدارک",
      text: "عکس‌ها، رادیوگرافی‌ها و فایل‌هایی که برای مشاوره لازم است، همه در یک جا." + later,
    },
    {
      target: '[data-tour="bell"]',
      title: "اعلان‌ها",
      text: "هر خبر تازه، مثل رزرو نوبت یا رسیدن طرح درمان، اینجا نشان داده می‌شود؛ خبرهای مهم با پیامک هم به شما می‌رسد.",
    },
    {
      title: "همه چیز آماده است",
      text: "هر وقت دوباره به این راهنما نیاز داشتید، از صفحهٔ «حساب» آن را باز کنید.",
    },
  ];
}
