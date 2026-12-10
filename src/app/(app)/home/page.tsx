"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock, Check, ChevronLeft, FolderOpen, Images } from "lucide-react";
import { useSession } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";
import { CONSULTANT_PROMISE_MINUTES, displayName, getPerson, getToothMarks, listAppointments, listCases, listDoctors, listFiles, listPlans, upcoming, type Appointment, type Case, type User } from "@/lib/api";
import { formatDateTime, toFa } from "@/lib/format";

const PROCESS = ["ثبت‌نام", "تماس مشاور", "تشکیل پرونده", "رزرو نوبت", "مشاوره با پزشک", "طرح درمان"];

export default function HomePage() {
  const { user } = useSession();
  const [consultant, setConsultant] = useState<User | null>(null);
  const [cases, setCases] = useState<Case[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [fileCount, setFileCount] = useState(0);
  const [markCount, setMarkCount] = useState(0);
  const [planCount, setPlanCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [c, a, d, f, m, plans, person] = await Promise.all([listCases(user.id), listAppointments(user.id), listDoctors(), listFiles(user.id), getToothMarks(user.id), listPlans(user.id), user.consultantId ? getPerson(user.consultantId) : null]);
      setPlanCount(plans.length);
      setCases(c);
      setAppointments(a);
      setDoctors(d);
      setFileCount(f.length);
      setMarkCount(m.length);
      setConsultant(person);
      setLoaded(true);
    })();
  }, [user]);

  if (!user || !loaded) return null;
  const next = upcoming(appointments)[0];
  // where the patient is on the path: waiting for the call, case being opened, booking, the call,
  // waiting for the treatment plan, or everything done
  const called = appointments.some((a) => a.status === "completed");
  const step = !user.consultantId ? 1 : cases.length === 0 ? 2 : planCount ? 6 : next ? 4 : called ? 5 : 3;
  const links = [
    ["/chart", "نمودار دندان", markCount ? `${toFa(markCount)} مورد ثبت‌شده` : "هنوز اطلاعاتی ثبت نشده است", ToothIcon],
    ["/cases", "پرونده‌ها", planCount ? "طرح درمان شما آماده است" : cases.length ? `${toFa(cases.length)} پرونده` : "پرونده‌ای باز نشده است", FolderOpen],
    ["/documents", "تصاویر و مدارک", fileCount ? `${toFa(fileCount)} فایل` : "فایلی بارگذاری نشده است", Images],
  ] as const;

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">سلام {user.firstName}</h1>
        <p className="mt-1 text-muted">{consultant ? "پروندهٔ شما در دست مشاور کلینیک است." : "خوش آمدید. مشاور کلینیک به‌زودی با شما تماس می‌گیرد."}</p>
      </header>

      {next && (
        <section className="card flex flex-wrap items-center gap-4 border-emerald-200 bg-emerald-50/60 p-5 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 shadow-sm">
            <CalendarClock size={22} />
          </span>
          <div>
            <p className="text-sm font-semibold text-emerald-700">نوبت بعدی شما</p>
            <p className="text-lg font-extrabold">{formatDateTime(next.start)}</p>
            <p className="text-sm text-muted">
              {displayName(doctors.find((d) => d.id === next.doctorId))}، {next.type === "video" ? "تماس تصویری" : "تماس صوتی"}
            </p>
          </div>
        </section>
      )}

      {consultant ? <AssignedCard consultant={consultant} hasCase={cases.length > 0} /> : <ConsultantCard user={user} />}
      <ProcessCard current={step} />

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
    </>
  );
}

function AssignedCard({ consultant, hasCase }: { consultant: User; hasCase: boolean }) {
  return (
    <section className="card flex flex-wrap items-center gap-5 bg-linear-to-bl from-brand-50 to-white p-6 sm:p-8" style={{ "--i": 1 } as CSSProperties}>
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white text-2xl font-bold text-brand-700 shadow-sm ring-1 ring-brand-100">{consultant.firstName?.[0]}</span>
      <div>
        <p className="text-sm font-semibold text-brand-700">مشاور شما</p>
        <h2 className="text-xl font-extrabold leading-9">{displayName(consultant)}</h2>
        <p className="mt-1 text-sm leading-7 text-muted">{hasCase ? "مشاور پروندهٔ شما را تشکیل داده است و پیگیر نوبت‌ها و مدارک شماست." : "مشاور پروندهٔ شما را پذیرفته است و پس از تماس، مشکل شما را ثبت می‌کند."}</p>
      </div>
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
