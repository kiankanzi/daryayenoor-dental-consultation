"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock, ClipboardList, FolderOpen, Inbox, UsersRound, Wallet } from "lucide-react";
import ActivityList from "@/components/admin/ActivityList";
import { AppointmentList } from "@/components/appointments";
import { useSession } from "@/components/SessionProvider";
import { EmptyState } from "@/components/ui";
import { ApiError, CONSULTANT_PROMISE_MINUTES, DATA_CHANGED, assignConsultant, displayName, getOverview, listActivity, listUsers, type Activity, type Overview, type User } from "@/lib/api";
import { ageFromBirthYear, formatMobile, formatToman, toFa } from "@/lib/format";
import { Loading } from "@/components/Loading";

const LIMIT = CONSULTANT_PROMISE_MINUTES * 60;

export default function AdminHomePage() {
  const { user } = useSession();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [o, u, a] = await Promise.all([getOverview(), listUsers(), listActivity()]);
    setUsers(u);
    setActivity(a);
    setOverview(o);
  }, []);
  useEffect(() => {
    load();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    // the queue is kept fresh, so a patient a consultant has just accepted is not handed to someone else
    const refresh = setInterval(() => document.visibilityState === "visible" && load(), 8000);
    window.addEventListener("storage", load);
    window.addEventListener(DATA_CHANGED, load);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
      window.removeEventListener("storage", load);
      window.removeEventListener(DATA_CHANGED, load);
    };
  }, [load]);

  if (!user || !overview) return <Loading />;
  const consultants = users.filter((u) => u.role === "consultant" && !u.disabledAt);
  const doctors = users.filter((u) => u.role === "doctor");
  const patients = users.filter((u) => u.role === "patient");
  const tiles = [
    ["/admin/patients", "بیمار", toFa(overview.patients), UsersRound],
    ["/admin#queue", "در صف انتظار اکانت منیجر", toFa(overview.queue.length), Inbox],
    ["/admin/patients", "مشاورهٔ باز", toFa(overview.openCases), FolderOpen],
    ["/admin#upcoming", "نوبت پیش رو", toFa(overview.upcoming.length), CalendarClock],
    ["/admin/patients", "طرح درمان ارسال‌شده", toFa(overview.submittedPlans), ClipboardList],
    ["/admin/patients", "پرداخت ثبت‌شده", formatToman(overview.paid), Wallet],
  ] as const;

  async function assign(patientId: string, consultantId: string) {
    if (!consultantId) return;
    try {
      await assignConsultant(patientId, consultantId);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "واگذاری انجام نشد.");
    }
    load();
  }

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">سلام {user.firstName}</h1>
        <p className="mt-1 text-muted">وضعیت امروز مشاورهٔ آنلاین کلینیک.</p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3" style={{ "--i": 1 } as CSSProperties}>
        {tiles.map(([href, label, value, Icon]) => (
          <Link key={label} href={href} className="card flex items-center gap-3 p-4 transition-[transform,box-shadow,border-color] duration-300 ease-(--ease-out) hover:-translate-y-1 hover:border-brand-200 hover:shadow-(--shadow-lift) sm:gap-4 sm:p-5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <Icon size={22} />
            </span>
            <span className="min-w-0">
              <span className={`block font-extrabold tabular-nums ${value.length > 8 ? "text-base leading-8 sm:text-xl" : "text-xl sm:text-2xl"}`}>{value}</span>
              <span className="block text-xs text-muted sm:text-sm">{label}</span>
            </span>
          </Link>
        ))}
      </section>

      <section id="queue" className="card scroll-mt-24 p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">صف انتظار اکانت منیجر</h2>
        <p className="mt-1 text-sm text-muted">بیمارانی که ثبت‌نام کرده‌اند و هنوز اکانت منیجری آن‌ها را نپذیرفته است. می‌توانید خودتان بیمار را به یک اکانت منیجر واگذار کنید.</p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        {overview.queue.length === 0 ? (
          <EmptyState compact icon={Inbox} title="بیماری در صف نیست" text="همهٔ بیماران ثبت‌نام‌شده اکانت منیجر دارند." />
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {overview.queue.map((p) => {
              const left = LIMIT - Math.floor((now - new Date(p.queuedAt ?? p.createdAt).getTime()) / 1000);
              const late = left <= 0;
              const shown = Math.abs(left);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{p.firstName?.[0]}</span>
                  <div className="min-w-0">
                    <p className="font-bold">{displayName(p)}</p>
                    <p className="text-sm text-muted">
                      {p.birthYear && <>{toFa(ageFromBirthYear(p.birthYear))} ساله، </>}
                      <span dir="ltr">{formatMobile(p.mobile)}</span>
                    </p>
                  </div>
                  <p className={`mr-auto text-sm font-semibold tabular-nums ${late ? "text-danger" : "text-brand-700"}`}>
                    {late ? "تأخیر: " : "مهلت تماس: "}
                    <span dir="ltr">
                      {toFa(String(Math.floor(shown / 60)).padStart(2, "0"))}:{toFa(String(shown % 60).padStart(2, "0"))}
                    </span>
                  </p>
                  <select aria-label={`واگذاری ${displayName(p)} به اکانت منیجر`} className="field !w-auto !py-2 text-sm" value="" onChange={(e) => assign(p.id, e.target.value)}>
                    <option value="">واگذاری به اکانت منیجر…</option>
                    {consultants.map((c) => (
                      <option key={c.id} value={c.id}>
                        {displayName(c)}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {overview.upcoming.length > 0 && (
        <section id="upcoming" className="card scroll-mt-24 p-5 sm:p-7" style={{ "--i": 3 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">نوبت‌های پیش رو</h2>
          <AppointmentList appointments={overview.upcoming.slice(0, 6)} doctors={doctors} patients={patients} patientHref={(id) => `/admin/patient?id=${id}`} onChange={load} />
          {overview.upcoming.length > 6 && <p className="mt-2 text-sm text-muted">و {toFa(overview.upcoming.length - 6)} نوبت دیگر.</p>}
        </section>
      )}

      <section className="card p-5 sm:p-7" style={{ "--i": 4 } as CSSProperties}>
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-extrabold">آخرین فعالیت‌ها</h2>
          {activity.length > 0 && (
            <Link href="/admin/activity" className="mr-auto text-sm font-semibold text-brand-600">
              همهٔ فعالیت‌ها
            </Link>
          )}
        </div>
        {activity.length === 0 ? <p className="mt-3 text-sm text-muted">هنوز فعالیتی ثبت نشده است. هر کاری که کارکنان یا بیماران انجام دهند اینجا ثبت می‌شود.</p> : <ActivityList items={activity.slice(0, 8)} />}
      </section>
    </>
  );
}
