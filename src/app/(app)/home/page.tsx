"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock, Check, ChevronLeft, ClipboardList, History, Images, MessageCircle, Phone, Star, Video, Wallet } from "lucide-react";
import ActivityList from "@/components/admin/ActivityList";
import { useNow } from "@/components/appointments";
import CountdownRing, { useCountdown } from "@/components/Countdown";
import { usePolling, useUnread } from "@/components/chat/useUnread";
import { useSession } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";
import { CONSULTANT_PROMISE_MINUTES, appointmentPhase, displayName, getPerson, getToothMarks, listAppointments, listCases, listDoctors, listFiles, listPayments, listPlans, listSurveys, listTimeline, markTourSeen, upcoming, type Activity, type Appointment, type Case, type Payment, type SurveyView, type TreatmentPlan, type User } from "@/lib/api";
import { CALL_OPENS_MINUTES_BEFORE, LOCKED_NOTICE } from "@/lib/case-meta";
import { formatDateTime, formatToman, toFa } from "@/lib/format";
import { markEntries, marksAt, type ToothMark } from "@/lib/tooth-states";
import { Loading } from "@/components/Loading";
import dynamic from "next/dynamic";
import { TOUR_AGAIN, patientTour } from "@/components/patient-tour";

const Tour = dynamic(() => import("@/components/Tour"), { ssr: false });

// The chart is the heaviest part of this page to draw. It arrives just after the cards above it, in
// a space kept at about its size so nothing below it moves.
const chartSpace = () => <div aria-hidden="true" className="skeleton h-[47rem] rounded-xl sm:h-[40rem]" />;
const ChartDemo = dynamic(() => import("@/components/ChartDemo"), { loading: chartSpace });
const ChartPanel = dynamic(() => import("@/components/ChartPanel"), { loading: chartSpace });

const PROCESS = ["ثبت‌نام", "تماس اکانت منیجر", "ثبت مشاوره", "رزرو نوبت", "مشاوره با پزشک", "تشخیص و طرح درمان"];

interface Data {
  consultant: User | null;
  cases: Case[];
  appointments: Appointment[];
  doctors: User[];
  plans: TreatmentPlan[];
  payments: Payment[];
  timeline: Activity[];
  surveys: SurveyView[];
  files: number;
  marks: ToothMark[];
}

export default function HomePage() {
  const { user, setUser } = useSession();
  const [data, setData] = useState<Data | null>(null);
  // the walkthrough: at the first visit, or when asked for again from the account page
  const [touring, setTouring] = useState(false);
  useEffect(() => {
    if (!data || !user) return;
    let again = false;
    try {
      again = sessionStorage.getItem(TOUR_AGAIN) === "1";
    } catch {
      // storage may be off; the first visit still counts from the server
    }
    if (!user.tourSeenAt || again) setTouring(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!data, user?.id]);
  const endTour = useCallback(() => {
    setTouring(false);
    try {
      sessionStorage.removeItem(TOUR_AGAIN);
    } catch {}
    if (user && !user.tourSeenAt) markTourSeen().then(setUser).catch(() => {});
  }, [user, setUser]);
  const unread = useUnread();
  const now = useNow();

  const load = useCallback(() => {
    if (!user) return;
    Promise.all([listCases(user.id), listAppointments(user.id), listDoctors(), listFiles(user.id), getToothMarks(user.id), listPlans(user.id), listPayments(user.id), listTimeline(user.id), user.consultantId ? getPerson(user.consultantId) : null, listSurveys()])
      .then(([cases, appointments, doctors, files, marks, plans, payments, timeline, consultant, surveys]) => setData({ cases, appointments, doctors, plans, payments, timeline, consultant, files: files.length, marks, surveys }))
      .catch(() => {});
  }, [user]);
  // the account manager works on the file while the patient is looking: the page keeps up
  usePolling(load, 10);

  if (!user || !data) return <Loading />;
  const { consultant, cases, appointments, doctors, plans, payments, timeline } = data;
  const next = upcoming(appointments)[0];
  const plan = plans[plans.length - 1];
  // where the patient is on the path: waiting for the call, case being opened, booking, the call,
  // waiting for the treatment plan, or everything done
  const called = appointments.some((a) => a.status === "completed");
  // until the account manager has spoken to the patient, only this page, the chat and the profile are open
  const locked = !user.contactedAt;
  const diagnosed = cases.some((c) => c.diagnosis);
  // every consultation is over and the doctor found no treatment needed: the path is complete
  const concluded = !next && plans.length === 0 && cases.length > 0 && cases.every((c) => c.closedAt) && cases.some((c) => c.diagnosis?.noPlan);
  const step = locked ? 1 : cases.length === 0 ? 2 : plans.length || concluded ? 6 : next ? 4 : called || diagnosed ? 5 : 3;
  const recorded = markEntries(marksAt(data.marks)).length;
  const links = [
    ["/chart", "نمودار دندان", recorded ? `${toFa(recorded)} مورد ثبت‌شده` : "هنوز اطلاعاتی ثبت نشده است", ToothIcon],
    ["/cases", "تاریخچه", cases.length ? `${toFa(cases.length)} مشاوره` : "مشاوره‌ای ثبت نشده است", History],
    ["/documents", "تصاویر و مدارک", data.files ? `${toFa(data.files)} فایل` : "فایلی بارگذاری نشده است", Images],
  ] as const;
  const planTotal = plan?.items.reduce((sum, i) => sum + i.price, 0) ?? 0;
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">سلام {user.firstName}</h1>
        <p className="mt-1 text-muted">{locked ? "خوش آمدید. اکانت منیجر کلینیک به‌زودی با شما تماس می‌گیرد." : next ? "نوبت مشاورهٔ شما رزرو شده است." : plan ? "طرح درمان شما آماده است." : "پروندهٔ شما در دست اکانت منیجر کلینیک است."}</p>
      </header>

      {next && <NextAppointment a={next} doctor={doctors.find((d) => d.id === next.doctorId)} now={now} />}

      {data.surveys
        .filter((s) => !s.answeredAt)
        .slice(0, 1)
        .map((s) => (
          <Link key={s.id} href={`/survey?id=${s.id}`} className="card flex items-center gap-4 border-gold-200 bg-gold-50/60 p-5 transition-[box-shadow,border-color] duration-200 hover:shadow-(--shadow-lift) sm:p-6" data-survey-invite>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-gold-700 shadow-(--shadow-soft)">
              <Star size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">نظر شما دربارهٔ مشاورهٔ «{s.caseTitle}»</span>
              <span className="block text-sm leading-7 text-muted">مشاوره به پایان رسید. با چند پرسش کوتاه به ما بگویید چطور بود.</span>
            </span>
            {/* .btn sets its own display, so the wide-screen button is wrapped to be hidden on phones */}
            <span className="hidden shrink-0 sm:block">
              <span className="btn btn-primary">شرکت در نظرسنجی</span>
            </span>
            <ChevronLeft size={20} className="shrink-0 text-muted sm:hidden" />
          </Link>
        ))}

      {locked || !consultant ? (
        <WaitingCard user={user} consultant={consultant} unread={unread} />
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
              <p className="mt-2 text-lg font-extrabold leading-8">{cases.length === 0 ? "ثبت مشاوره توسط اکانت منیجر" : next ? "مشاوره با پزشک" : concluded ? "مشاوره با تشخیص پزشک به پایان رسید" : diagnosed ? "دریافت طرح درمان از پزشک" : called ? "ثبت تشخیص پزشک" : "هماهنگی نوبت مشاوره"}</p>
              <p className="mt-1 text-sm leading-7 text-muted">{cases.length === 0 ? "اکانت منیجر مشکل شما را در مشاوره ثبت می‌کند و پزشک مشاوره را تعیین می‌کند." : next ? "در زمان نوبت، از همین صفحه وارد اتاق تماس شوید." : concluded ? "پزشک پس از بررسی، درمانی لازم ندانست. تشخیص او را در «تاریخچه» می‌بینید؛ اگر پرسشی دارید، به اکانت منیجر پیام دهید." : diagnosed ? "پزشک درمان‌های پیشنهادی و هزینهٔ تقریبی آن‌ها را برای شما می‌فرستد." : called ? "پزشک پس از مشاوره، تشخیص خود را ثبت می‌کند و روی نمودار دندان شما نمایش داده می‌شود." : "اکانت منیجر برای شما از ساعات کاری پزشک نوبت می‌گیرد. اگر زمان خاصی در نظر دارید به او پیام دهید."}</p>
            </div>
          )}
        </div>
      )}

      <section className="card scroll-mt-24 p-5 sm:p-8" style={{ "--i": 2 } as CSSProperties} data-home-chart data-tour="chart">
        {locked ? (
          <>
            <h2 className="mb-5 text-lg font-extrabold">نمودار دندان شما چگونه ساخته می‌شود</h2>
            <ChartDemo />
          </>
        ) : (
          <ChartPanel marks={data.marks} person={user} heading={<h2 className="text-lg font-extrabold">نمودار دندان‌های شما</h2>} emptyText="هنوز چیزی ثبت نشده است؛ پس از ثبت مشاوره، مشکل شما اینجا نمایش داده می‌شود" />
        )}
      </section>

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

      {!locked && (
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
      )}

      {!locked && timeline.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 4 } as CSSProperties}>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-extrabold">آخرین رویدادهای پرونده</h2>
            {timeline.length > 4 && (
              <Link href="/cases?tab=history" className="mr-auto text-sm font-semibold text-brand-600">
                همهٔ رویدادها
              </Link>
            )}
          </div>
          <ActivityList items={timeline.slice(0, 4)} own />
        </section>
      )}
      {touring && <Tour steps={patientTour(locked)} onClose={endTour} />}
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
    <section className="card flex flex-col bg-linear-to-bl from-brand-50 to-white p-6" data-tour="manager">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-xl font-bold text-brand-700 shadow-sm ring-1 ring-brand-100">{consultant.firstName?.[0]}</span>
        <div>
          <p className="text-sm font-semibold text-brand-700">اکانت منیجر شما</p>
          <h2 className="text-xl font-extrabold leading-8">{displayName(consultant)}</h2>
        </div>
      </div>
      <p className="mt-3 text-sm leading-7 text-muted">{hasCase ? "اکانت منیجر پیگیر نوبت‌ها و مدارک شماست. هر پرسشی دارید برای او بنویسید." : "اکانت منیجر با شما صحبت کرده است و مشکل شما را در مشاوره ثبت می‌کند."}</p>
      <Link href="/messages" className="btn btn-primary mt-4 self-start !py-2.5 text-sm">
        <MessageCircle size={17} />
        پیام به اکانت منیجر
        {unread > 0 && <span className="rounded-full bg-white px-2 text-xs font-bold text-brand-700">{toFa(unread)} تازه</span>}
      </Link>
    </section>
  );
}

/** The wait for the account manager's call: the countdown, who has taken the patient on, and a way to leave a message. */
function WaitingCard({ user, consultant, unread }: { user: User; consultant: User | null; unread: number }) {
  const left = useCountdown(user.queuedAt);
  return (
    <section className="card flex flex-col items-center gap-6 bg-linear-to-bl from-brand-50 to-white p-6 sm:flex-row sm:p-8" style={{ "--i": 1 } as CSSProperties} data-waiting data-tour="manager">
      <CountdownRing left={left} />
      <div className="text-center sm:text-right">
        <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
          <span className="relative grid h-2 w-2 place-items-center">
            <span className="pulse-ring absolute inset-0 rounded-full bg-brand-500" />
            <span className="relative h-2 w-2 rounded-full bg-brand-600" />
          </span>
          {consultant ? "در انتظار تماس" : "در صف تماس"}
        </p>
        <h2 className="mt-3 text-xl font-extrabold leading-9">{consultant ? `${displayName(consultant)}، اکانت منیجر شما، به‌زودی تماس می‌گیرد` : left === 0 ? "اکانت منیجر به‌زودی با شما تماس می‌گیرد" : `اکانت منیجر حداکثر تا ${toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه پس از ثبت‌نام تماس می‌گیرد`}</h2>
        <p className="mt-1 text-sm leading-7 text-muted">تا آن زمان می‌توانید پیام بگذارید. {LOCKED_NOTICE}</p>
        <Link href="/messages" className="btn btn-primary mt-4 !py-2.5 text-sm">
          <MessageCircle size={17} />
          پیام به اکانت منیجر
          {unread > 0 && <span className="rounded-full bg-white px-2 text-xs font-bold text-brand-700">{toFa(unread)} تازه</span>}
        </Link>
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
    <section className="card p-6 sm:p-8" style={{ "--i": 2 } as CSSProperties} data-tour="process">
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
