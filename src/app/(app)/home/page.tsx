"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock, Check, ChevronLeft, History, Images, MessageCircle, Star, Video, Wallet } from "lucide-react";
import ActivityList from "@/components/admin/ActivityList";
import { useNow } from "@/components/appointments";
import CountdownRing, { useCountdown } from "@/components/Countdown";
import { usePolling, useUnread } from "@/components/chat/useUnread";
import { useSession } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";
import { CONSULTANT_PROMISE_MINUTES, PHONE_CALL_NOTE, appointmentPhase, displayName, getPerson, getToothMarks, listAppointments, listCases, listDoctors, listFiles, listPayments, listPlans, listSurveys, listTimeline, markTourSeen, upcoming, type Activity, type Appointment, type Case, type Payment, type SurveyView, type TreatmentPlan, type User } from "@/lib/api";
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

  // the page's heading says where the patient stands, not hello
  const status = locked ? "در انتظار تماس اکانت منیجر" : next ? "نوبت مشاورهٔ شما رزرو شده است" : plan ? "طرح درمان شما آماده است" : concluded ? "مشاورهٔ شما به پایان رسید" : "پروندهٔ شما در دست اکانت منیجر است";

  return (
    <>
      <header>
        <p className="eyebrow">پروندهٔ {displayName(user)}</p>
        <h1 className="mt-1 text-[1.625rem] font-semibold sm:text-[1.875rem]">{status}</h1>
      </header>

      {next && <NextAppointment a={next} doctor={doctors.find((d) => d.id === next.doctorId)} now={now} />}

      {data.surveys
        .filter((s) => !s.answeredAt)
        .slice(0, 1)
        .map((s) => (
          <Link key={s.id} href={`/survey?id=${s.id}`} className="card flex items-center gap-4 p-5 transition-colors hover:border-line-strong sm:p-6" data-survey-invite>
            <Star size={22} className="shrink-0 text-gold-600" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">نظر شما دربارهٔ مشاورهٔ «{s.caseTitle}»</span>
              <span className="block text-[0.9375rem] leading-7 text-muted">مشاوره به پایان رسید. با چند پرسش کوتاه به ما بگویید چطور بود.</span>
            </span>
            {/* .btn sets its own display, so the wide-screen button is wrapped to be hidden on phones */}
            <span className="hidden shrink-0 sm:block">
              <span className="btn btn-line">شرکت در نظرسنجی</span>
            </span>
            <ChevronLeft size={20} className="shrink-0 text-faint sm:hidden" />
          </Link>
        ))}

      {locked || !consultant ? (
        <WaitingCard user={user} consultant={consultant} unread={unread} />
      ) : (
        <div className="card grid divide-y divide-line lg:grid-cols-2 lg:divide-x lg:divide-y-0" style={{ "--i": 1 } as CSSProperties}>
          <AssignedCard consultant={consultant} hasCase={cases.length > 0} unread={unread} />
          {plan ? (
            <Link href="/cases?tab=plans" className="group flex flex-col p-6 transition-colors hover:bg-canvas/70 sm:p-7">
              <p className="eyebrow">طرح درمان</p>
              <p className="nums mt-2 text-[1.75rem] font-medium leading-tight">{formatToman(planTotal)}</p>
              <p className="mt-1 text-[0.9375rem] text-muted">
                برآورد {toFa(plan.items.length)} درمان پیشنهادی
                {plan.items.some((i) => i.status === "completed") && <>، {toFa(plan.items.filter((i) => i.status === "completed").length)} مورد انجام شده</>}
              </p>
              <p className="mt-auto flex items-center gap-1 pt-5 text-[0.9375rem] font-medium">
                دیدن طرح درمان
                <ChevronLeft size={16} className="text-faint" />
              </p>
            </Link>
          ) : (
            <div className="flex flex-col p-6 sm:p-7">
              <p className="eyebrow">گام بعدی</p>
              <p className="mt-1 text-lg font-medium leading-8">{cases.length === 0 ? "ثبت مشاوره توسط اکانت منیجر" : next ? "مشاوره با پزشک" : concluded ? "مشاوره با تشخیص پزشک به پایان رسید" : diagnosed ? "دریافت طرح درمان از پزشک" : called ? "ثبت تشخیص پزشک" : "هماهنگی نوبت مشاوره"}</p>
              <p className="mt-1 text-[0.9375rem] leading-7 text-muted">{cases.length === 0 ? "اکانت منیجر مشکل شما را در مشاوره ثبت می‌کند و پزشک مشاوره را تعیین می‌کند." : next ? "در زمان نوبت، از همین صفحه وارد اتاق تماس شوید." : concluded ? "پزشک پس از بررسی، درمانی لازم ندانست. تشخیص او را در «تاریخچه» می‌بینید؛ اگر پرسشی دارید، به اکانت منیجر پیام دهید." : diagnosed ? "پزشک درمان‌های پیشنهادی و هزینهٔ تقریبی آن‌ها را برای شما می‌فرستد." : called ? "پزشک پس از مشاوره، تشخیص خود را ثبت می‌کند و روی نمودار دندان شما نمایش داده می‌شود." : "اکانت منیجر برای شما از ساعات کاری پزشک نوبت می‌گیرد. اگر زمان خاصی در نظر دارید به او پیام دهید."}</p>
            </div>
          )}
        </div>
      )}

      <section className="card scroll-mt-24 p-5 sm:p-8" style={{ "--i": 2 } as CSSProperties} data-home-chart data-tour="chart">
        {locked ? (
          <>
            <h2 className="mb-5 text-lg font-semibold">نمودار دندان شما چگونه ساخته می‌شود</h2>
            <ChartDemo />
          </>
        ) : (
          <ChartPanel marks={data.marks} person={user} heading={<h2 className="text-lg font-semibold">نمودار دندان‌های شما</h2>} emptyText="هنوز چیزی ثبت نشده است؛ پس از ثبت مشاوره، مشکل شما اینجا نمایش داده می‌شود" />
        )}
      </section>

      <ProcessCard current={step} />

      {!locked && (
        <section aria-label="بخش‌های پرونده" className="card grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0" style={{ "--i": 3 } as CSSProperties}>
          {links.map(([href, title, state, Icon]) => (
            <Link key={href} href={href} className="flex items-center gap-3.5 px-5 py-4 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-canvas/70 sm:py-5 sm:first:rounded-none sm:last:rounded-none">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon size={20} />
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{title}</span>
                <span className="block truncate text-sm text-faint">{state}</span>
              </span>
              <ChevronLeft size={18} className="ms-auto shrink-0 text-faint" />
            </Link>
          ))}
        </section>
      )}

      {payments.length > 0 && (
        <Link href="/cases?tab=payments" className="card flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:border-line-strong sm:px-6" style={{ "--i": 3 } as CSSProperties}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-100 text-gold-700">
            <Wallet size={20} />
          </span>
          <span>
            <span className="block font-medium">پرداخت‌های ثبت‌شده</span>
            <span className="block text-sm text-faint">{toFa(payments.length)} پرداخت</span>
          </span>
          <span className="nums ms-auto text-lg font-medium">{formatToman(paid)}</span>
        </Link>
      )}

      {!locked && timeline.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 4 } as CSSProperties}>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">آخرین رویدادهای پرونده</h2>
            {timeline.length > 4 && (
              <Link href="/cases?tab=history" className="ms-auto text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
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
  // a phone call has no room: the doctor rings the patient's own number
  const video = a.type === "video";
  const minutes = Math.round((new Date(a.start).getTime() - now) / 60_000);
  const wait = minutes <= 0 ? "زمان نوبت فرا رسیده است" : minutes < 60 ? `${toFa(minutes)} دقیقهٔ دیگر` : minutes < 48 * 60 ? `حدود ${toFa(Math.round(minutes / 60))} ساعت دیگر` : `${toFa(Math.round(minutes / 1440))} روز دیگر`;
  return (
    <section className="card flex flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex items-center gap-2 text-sm text-muted">
          {open ? <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" /> : <CalendarClock size={16} className="text-faint" />}
          {open ? (video ? "اتاق تماس باز است" : "زمان تماس است") : "نوبت بعدی شما"}، {wait}
        </p>
        <p className="mt-1 text-xl font-medium">{formatDateTime(a.start)}</p>
        <p className="text-[0.9375rem] text-muted">
          {displayName(doctor)}، {video ? "تماس تصویری" : "تماس تلفنی"}
        </p>
        {!video && <p className="mt-1 text-sm leading-6 text-faint" data-phone-call>{PHONE_CALL_NOTE}</p>}
      </div>
      {open && video ? (
        <Link href={`/call?id=${a.id}`} className="btn btn-primary w-full sm:w-auto">
          <Video size={18} />
          ورود به اتاق تماس
        </Link>
      ) : open ? null : (
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 sm:w-auto sm:flex-col sm:items-end">
          <Link href="/cases?tab=appointments" className="btn btn-line !min-h-10 text-sm">
            تغییر زمان یا لغو
          </Link>
          {video && <span className="text-[0.8125rem] text-faint">اتاق تماس {toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از نوبت باز می‌شود</span>}
        </div>
      )}
    </section>
  );
}

/** The message button, with the number of unread messages in it when there are some. */
function MessageButton({ unread, className = "" }: { unread: number; className?: string }) {
  return (
    <Link href="/messages" className={`btn btn-primary ${className}`}>
      <MessageCircle size={18} />
      پیام به اکانت منیجر
      {unread > 0 && <span className="nums rounded-md bg-white/20 px-1.5 text-[0.8125rem] leading-6">{toFa(unread)} تازه</span>}
    </Link>
  );
}

function AssignedCard({ consultant, hasCase, unread }: { consultant: User; hasCase: boolean; unread: number }) {
  return (
    <section className="flex flex-col p-6 sm:p-7" data-tour="manager">
      <p className="eyebrow">اکانت منیجر شما</p>
      <div className="mt-2 flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800">{consultant.firstName?.[0]}</span>
        <h2 className="text-xl font-semibold">{displayName(consultant)}</h2>
      </div>
      <p className="mt-3 text-[0.9375rem] leading-7 text-muted">{hasCase ? "اکانت منیجر پیگیر نوبت‌ها و مدارک شماست. هر پرسشی دارید برای او بنویسید." : "اکانت منیجر با شما صحبت کرده است و مشکل شما را در مشاوره ثبت می‌کند."}</p>
      <MessageButton unread={unread} className="mt-5 self-start" />
    </section>
  );
}

/** The wait for the account manager's call: the countdown, who has taken the patient on, and a way to leave a message. */
function WaitingCard({ user, consultant, unread }: { user: User; consultant: User | null; unread: number }) {
  const left = useCountdown(user.queuedAt);
  return (
    <section className="card flex flex-col items-center gap-6 p-6 sm:flex-row sm:gap-8 sm:p-8" style={{ "--i": 1 } as CSSProperties} data-waiting data-tour="manager">
      <CountdownRing left={left} size="h-36 w-36" />
      <div className="text-center sm:text-start">
        <p className="eyebrow">{consultant ? "در انتظار تماس" : "در صف تماس"}</p>
        <h2 className="mt-1 text-xl font-semibold leading-9">{consultant ? `${displayName(consultant)}، اکانت منیجر شما، به‌زودی تماس می‌گیرد` : left === 0 ? "اکانت منیجر به‌زودی با شما تماس می‌گیرد" : `اکانت منیجر حداکثر تا ${toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه پس از ثبت‌نام تماس می‌گیرد`}</h2>
        <p className="mt-1 text-[0.9375rem] leading-7 text-muted">تا آن زمان می‌توانید پیام بگذارید. {LOCKED_NOTICE}</p>
        <MessageButton unread={unread} className="mt-5" />
      </div>
    </section>
  );
}

function ProcessCard({ current }: { current: number }) {
  // the progress line grows to the current step once the card is on screen
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGrown(true), 300);
    return () => clearTimeout(t);
  }, []);
  const n = PROCESS.length;
  return (
    <section className="card p-6 sm:p-8" style={{ "--i": 2 } as CSSProperties} data-tour="process">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-semibold">مسیر مشاوره</h2>
        <p className="text-sm text-muted">{current >= n ? "همهٔ مراحل انجام شد" : `مرحلهٔ ${toFa(current + 1)} از ${toFa(n)}، ${PROCESS[current]}`}</p>
      </div>
      <ol className="relative mt-6 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        <span aria-hidden="true" className="absolute top-3.5 h-0.5 -translate-y-1/2 rounded-full bg-line" style={{ insetInline: `${50 / n}%` }} />
        <span aria-hidden="true" className="absolute top-3.5 h-0.5 -translate-y-1/2 rounded-full bg-brand-600 transition-[width] duration-500 ease-(--ease-out)" style={{ insetInlineStart: `${50 / n}%`, width: grown ? `${(Math.min(current, n - 1) / n) * 100}%` : "0%" }} />
        {PROCESS.map((label, i) => {
          const state = i < current ? "done" : i === current ? "current" : "todo";
          return (
            <li key={label} className="relative text-center" aria-current={state === "current" ? "step" : undefined}>
              <span className={`nums relative mx-auto grid h-7 w-7 place-items-center rounded-full text-sm transition-colors ${state === "done" ? "bg-brand-600 text-white" : state === "current" ? "bg-brand-50 font-semibold text-brand-700 ring-2 ring-brand-600" : "bg-white text-faint ring-1 ring-line-strong"}`}>
                {state === "done" ? <Check size={15} strokeWidth={2.5} /> : toFa(i + 1)}
              </span>
              {/* on a phone the line above names the current step; the labels need a wider screen */}
              <span className={`mt-2 block px-0.5 text-sm leading-6 max-sm:sr-only ${state === "todo" ? "text-faint" : state === "current" ? "font-medium text-ink" : "text-muted"}`}>{label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
