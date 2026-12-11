"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock, Check, ChevronLeft, ClipboardList, FolderOpen, Images, MessageCircle, Phone, Video, Wallet } from "lucide-react";
import ActivityList from "@/components/admin/ActivityList";
import { useNow } from "@/components/appointments";
import { usePolling, useUnread } from "@/components/chat/useUnread";
import { useSession } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";
import { CONSULTANT_PROMISE_MINUTES, appointmentPhase, displayName, getPerson, getToothMarks, listAppointments, listCases, listDoctors, listFiles, listPayments, listPlans, listTimeline, upcoming, type Activity, type Appointment, type Case, type Payment, type TreatmentPlan, type User } from "@/lib/api";
import { CALL_OPENS_MINUTES_BEFORE } from "@/lib/case-meta";
import { formatDateTime, formatToman, toFa } from "@/lib/format";

const PROCESS = ["ثبت‌نام", "تماس مشاور", "تشکیل پرونده", "رزرو نوبت", "مشاوره با پزشک", "طرح درمان"];

interface Data {
  consultant: User | null;
  cases: Case[];
  appointments: Appointment[];
  doctors: User[];
  plans: TreatmentPlan[];
  payments: Payment[];
  timeline: Activity[];
  files: number;
  marks: number;
}

export default function HomePage() {
  const { user } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const unread = useUnread();
  const now = useNow();

  const load = useCallback(() => {
    if (!user) return;
    Promise.all([listCases(user.id), listAppointments(user.id), listDoctors(), listFiles(user.id), getToothMarks(user.id), listPlans(user.id), listPayments(user.id), listTimeline(user.id), user.consultantId ? getPerson(user.consultantId) : null])
      .then(([cases, appointments, doctors, files, marks, plans, payments, timeline, consultant]) => setData({ cases, appointments, doctors, plans, payments, timeline, consultant, files: files.length, marks: marks.length }))
      .catch(() => {});
  }, [user]);
  // the consultant works on the file while the patient is looking: the page keeps up
  usePolling(load, 10);

  if (!user || !data) return null;
  const { consultant, cases, appointments, doctors, plans, payments, timeline } = data;
  const next = upcoming(appointments)[0];
  const plan = plans[plans.length - 1];
  // where the patient is on the path: waiting for the call, case being opened, booking, the call,
  // waiting for the treatment plan, or everything done
  const called = appointments.some((a) => a.status === "completed");
  const step = !user.consultantId ? 1 : cases.length === 0 ? 2 : plans.length ? 6 : next ? 4 : called ? 5 : 3;
  const links = [
    ["/chart", "نمودار دندان", data.marks ? `${toFa(data.marks)} مورد ثبت‌شده` : "هنوز اطلاعاتی ثبت نشده است", ToothIcon],
    ["/cases", "پرونده‌ها", cases.length ? `${toFa(cases.length)} پرونده` : "پرونده‌ای باز نشده است", FolderOpen],
    ["/documents", "تصاویر و مدارک", data.files ? `${toFa(data.files)} فایل` : "فایلی بارگذاری نشده است", Images],
  ] as const;
  const planTotal = plan?.items.reduce((sum, i) => sum + i.price, 0) ?? 0;
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">سلام {user.firstName}</h1>
        <p className="mt-1 text-muted">{!consultant ? "خوش آمدید. مشاور کلینیک به‌زودی با شما تماس می‌گیرد." : next ? "نوبت مشاورهٔ شما رزرو شده است." : plan ? "طرح درمان شما آماده است." : "پروندهٔ شما در دست مشاور کلینیک است."}</p>
      </header>

      {next && <NextAppointment a={next} doctor={doctors.find((d) => d.id === next.doctorId)} now={now} />}

      {!consultant ? (
        <ConsultantCard user={user} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2" style={{ "--i": 1 } as CSSProperties}>
          <AssignedCard consultant={consultant} hasCase={cases.length > 0} unread={unread} />
          {plan ? (
            <Link href="/cases?tab=plans" className="card group flex flex-col p-6 transition-[box-shadow,border-color] duration-300 hover:border-brand-200 hover:shadow-(--shadow-lift)">
              <p className="flex items-center gap-2 text-sm font-semibold text-brand-700">
                <ClipboardList size={17} />
                طرح درمان
              </p>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">{formatToman(planTotal)}</p>
              <p className="text-sm text-muted">
                برآورد {toFa(plan.items.length)} درمان پیشنهادی
                {plan.items.some((i) => i.status === "completed") && <>، {toFa(plan.items.filter((i) => i.status === "completed").length)} مورد انجام شده</>}
              </p>
              <p className="mt-auto flex items-center gap-1 pt-4 text-sm font-semibold text-brand-600">
                دیدن طرح درمان
                <ChevronLeft size={16} className="transition-transform group-hover:-translate-x-1" />
              </p>
            </Link>
          ) : (
            <div className="card flex flex-col justify-center p-6">
              <p className="flex items-center gap-2 text-sm font-semibold text-brand-700">
                <ClipboardList size={17} />
                گام بعدی
              </p>
              <p className="mt-2 text-lg font-extrabold leading-8">{cases.length === 0 ? "تشکیل پرونده توسط مشاور" : next ? "مشاوره با پزشک" : called ? "دریافت طرح درمان از پزشک" : "هماهنگی نوبت مشاوره"}</p>
              <p className="mt-1 text-sm leading-7 text-muted">{cases.length === 0 ? "مشاور در تماس تلفنی مشکل شما را می‌پرسد و آن را در پرونده ثبت می‌کند." : next ? "در زمان نوبت، از همین صفحه وارد اتاق تماس شوید." : called ? "پزشک پس از مشاوره، درمان‌های پیشنهادی و هزینهٔ تقریبی آن‌ها را برای شما می‌فرستد." : "مشاور برای شما از ساعات کاری پزشک نوبت می‌گیرد. اگر زمان خاصی در نظر دارید به او پیام دهید."}</p>
            </div>
          )}
        </div>
      )}

      <ProcessCard current={step} />

      {payments.length > 0 && (
        <Link href="/cases?tab=payments" className="card flex flex-wrap items-center gap-4 p-5 transition-[box-shadow,border-color] duration-300 hover:border-brand-200 hover:shadow-(--shadow-lift)" style={{ "--i": 3 } as CSSProperties}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <Wallet size={22} />
          </span>
          <span>
            <span className="block font-bold">پرداخت‌های ثبت‌شده</span>
            <span className="block text-sm text-muted">{toFa(payments.length)} پرداخت</span>
          </span>
          <span className="mr-auto text-lg font-extrabold tabular-nums text-brand-700">{formatToman(paid)}</span>
        </Link>
      )}

      <section className="grid gap-4 sm:grid-cols-3" style={{ "--i": 3 } as CSSProperties}>
        {links.map(([href, title, status, Icon]) => (
          <Link key={href} href={href} className="card group flex items-center gap-4 p-5 transition-[transform,box-shadow,border-color] duration-300 ease-(--ease-out) hover:-translate-y-1 hover:border-brand-200 hover:shadow-(--shadow-lift)">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
              <Icon size={22} />
            </span>
            <span className="min-w-0">
              <span className="block font-bold">{title}</span>
              <span className="block truncate text-sm text-muted">{status}</span>
            </span>
            <ChevronLeft size={18} className="mr-auto shrink-0 text-faint transition-transform group-hover:-translate-x-1 group-hover:text-brand-600" />
          </Link>
        ))}
      </section>

      {timeline.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 4 } as CSSProperties}>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-extrabold">آخرین رویدادهای پرونده</h2>
            {timeline.length > 4 && (
              <Link href="/cases?tab=history" className="mr-auto text-sm font-semibold text-brand-600">
                همهٔ تاریخچه
              </Link>
            )}
          </div>
          <ActivityList items={timeline.slice(0, 4)} own />
        </section>
      )}
    </>
  );
}

function NextAppointment({ a, doctor, now }: { a: Appointment; doctor: User | undefined; now: number }) {
  const open = appointmentPhase(a, now) === "open";
  const minutes = Math.round((new Date(a.start).getTime() - now) / 60_000);
  const wait = minutes <= 0 ? "زمان نوبت فرا رسیده است" : minutes < 60 ? `${toFa(minutes)} دقیقهٔ دیگر` : minutes < 48 * 60 ? `حدود ${toFa(Math.round(minutes / 60))} ساعت دیگر` : `${toFa(Math.round(minutes / 1440))} روز دیگر`;
  return (
    <section className="card flex flex-wrap items-center gap-x-4 gap-y-4 border-emerald-200 bg-emerald-50/60 p-5 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 shadow-sm">
        <CalendarClock size={22} />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-sm font-semibold text-emerald-700">
          {open ? "اتاق تماس باز است" : "نوبت بعدی شما"}، {wait}
        </p>
        <p className="text-lg font-extrabold">{formatDateTime(a.start)}</p>
        <p className="text-sm text-muted">
          {displayName(doctor)}، {a.type === "video" ? "تماس تصویری" : "تماس صوتی"}
        </p>
      </div>
      {open ? (
        <Link href={`/call?id=${a.id}`} className="btn w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto">
          {a.type === "video" ? <Video size={18} /> : <Phone size={18} />}
          ورود به اتاق تماس
        </Link>
      ) : (
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 sm:w-auto sm:flex-col sm:items-end">
          <Link href="/cases?tab=appointments" className="text-sm font-semibold text-emerald-700 hover:underline">
            تغییر زمان یا لغو
          </Link>
          <span className="text-xs text-muted">اتاق تماس {toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از نوبت باز می‌شود</span>
        </div>
      )}
    </section>
  );
}

function AssignedCard({ consultant, hasCase, unread }: { consultant: User; hasCase: boolean; unread: number }) {
  return (
    <section className="card flex flex-col bg-linear-to-bl from-brand-50 to-white p-6">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-xl font-bold text-brand-700 shadow-sm ring-1 ring-brand-100">{consultant.firstName?.[0]}</span>
        <div>
          <p className="text-sm font-semibold text-brand-700">مشاور شما</p>
          <h2 className="text-xl font-extrabold leading-8">{displayName(consultant)}</h2>
        </div>
      </div>
      <p className="mt-3 text-sm leading-7 text-muted">{hasCase ? "مشاور پیگیر نوبت‌ها و مدارک شماست. هر پرسشی دارید برای او بنویسید." : "مشاور پروندهٔ شما را پذیرفته است و پس از تماس، مشکل شما را ثبت می‌کند."}</p>
      <Link href="/messages" className="btn btn-primary mt-4 self-start !py-2.5 text-sm">
        <MessageCircle size={17} />
        پیام به مشاور
        {unread > 0 && <span className="rounded-full bg-white px-2 text-xs font-bold text-brand-700">{toFa(unread)} تازه</span>}
      </Link>
    </section>
  );
}

function ConsultantCard({ user }: { user: User }) {
  const total = CONSULTANT_PROMISE_MINUTES * 60;
  const deadline = user.queuedAt ? new Date(user.queuedAt).getTime() + total * 1000 : 0;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [deadline]);
  const mm = left === null ? "--" : String(Math.floor(left / 60)).padStart(2, "0");
  const ss = left === null ? "--" : String(left % 60).padStart(2, "0");
  const R = 52;
  const C = 2 * Math.PI * R;
  const fraction = left === null ? 1 : left / total;
  return (
    <section className="card flex flex-col items-center gap-6 bg-linear-to-bl from-brand-50 to-white p-6 sm:flex-row sm:p-8" style={{ "--i": 1 } as CSSProperties}>
      <div className="relative h-32 w-32 shrink-0" role="timer" aria-label={`زمان باقی‌مانده تا تماس مشاور: ${toFa(mm)} دقیقه و ${toFa(ss)} ثانیه`}>
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle cx={60} cy={60} r={R} fill="none" stroke="var(--color-brand-100)" strokeWidth={7} />
          <circle cx={60} cy={60} r={R} fill="none" stroke="var(--color-brand-600)" strokeWidth={7} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - fraction)} style={{ transition: "stroke-dashoffset 1s linear" }} />
        </svg>
        <p dir="ltr" className="absolute inset-0 grid place-items-center text-2xl font-extrabold tabular-nums text-brand-700">
          {toFa(mm)}:{toFa(ss)}
        </p>
      </div>
      <div className="text-center sm:text-right">
        <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
          <span className="relative grid h-2 w-2 place-items-center">
            <span className="pulse-ring absolute inset-0 rounded-full bg-brand-500" />
            <span className="relative h-2 w-2 rounded-full bg-brand-600" />
          </span>
          در صف تماس
        </p>
        {left === 0 ? (
          <h2 className="mt-3 text-xl font-extrabold leading-9">مشاور به‌زودی با شما تماس می‌گیرد</h2>
        ) : (
          <h2 className="mt-3 text-xl font-extrabold leading-9">مشاور حداکثر تا {toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه پس از ثبت‌نام تماس می‌گیرد</h2>
        )}
        <p className="mt-1 text-sm leading-7 text-muted">در این نسخه، مشاور ثبت مشکل، بارگذاری عکس‌ها و رزرو نوبت را برای شما انجام می‌دهد.</p>
      </div>
    </section>
  );
}

function ProcessCard({ current }: { current: number }) {
  // the progress line grows to the current step once the card is on screen
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGrown(true), 350);
    return () => clearTimeout(t);
  }, []);
  const n = PROCESS.length;
  return (
    <section className="card p-6 sm:p-8" style={{ "--i": 2 } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-extrabold">مسیر مشاوره</h2>
        <p className="text-sm text-muted">{current >= n ? "همهٔ مراحل انجام شد" : `مرحلهٔ ${toFa(current + 1)} از ${toFa(n)}`}</p>
      </div>
      <ol className="relative mt-6 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        <span aria-hidden="true" className="absolute top-4 h-0.5 bg-line" style={{ insetInline: `${50 / n}%` }} />
        <span aria-hidden="true" className="absolute top-4 h-0.5 bg-brand-600 transition-[width] duration-1000 ease-(--ease-out)" style={{ insetInlineStart: `${50 / n}%`, width: grown ? `${(Math.min(current, n - 1) / n) * 100}%` : "0%" }} />
        {PROCESS.map((label, i) => {
          const state = i < current ? "done" : i === current ? "current" : "todo";
          return (
            <li key={label} className="relative text-center" aria-current={state === "current" ? "step" : undefined}>
              <span className={`relative mx-auto grid h-8 w-8 place-items-center rounded-full text-sm font-bold transition-colors duration-500 ${state === "done" ? "bg-brand-600 text-white" : state === "current" ? "bg-white text-brand-600 ring-2 ring-brand-600" : "bg-white text-faint ring-1 ring-line"}`}>
                {state === "current" && <span className="pulse-ring absolute inset-0 rounded-full bg-brand-300" />}
                <span className="relative">{state === "done" ? <Check size={16} strokeWidth={3} /> : toFa(i + 1)}</span>
              </span>
              <span className={`mt-2 block px-0.5 text-[11px] leading-5 sm:text-sm ${state === "todo" ? "text-faint" : "font-semibold text-ink"}`}>{label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
