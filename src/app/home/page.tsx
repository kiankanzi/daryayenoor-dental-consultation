"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import ToothChart from "@/components/ToothChart";
import { BetaTag, CLINIC_NAME, Logo } from "@/components/Brand";
import { useSession, useStage } from "@/components/SessionProvider";
import { CONSULTANT_PROMISE_MINUTES, getToothMarks, logout, resetDemo, type User } from "@/lib/api";
import { ageFromIso, formatJalali, formatMobile, toFa } from "@/lib/format";
import type { Dentition } from "@/lib/teeth";
import { SAMPLE_MARKS, type ToothMark } from "@/lib/tooth-states";

const NAV = [
  ["#chart", "نمودار دندان"],
  ["#cases", "پرونده‌ها"],
  ["#media", "مدارک"],
  ["#account", "حساب"],
] as const;

const PROCESS = ["ثبت‌نام", "تماس مشاور", "تشکیل پرونده", "رزرو نوبت", "مشاوره با پزشک", "طرح درمان"];

export default function HomePage() {
  const ready = useStage("ready");
  const { user, setUser } = useSession();
  const router = useRouter();
  const [marks, setMarks] = useState<ToothMark[]>([]);
  const [sample, setSample] = useState(false);
  const [dentition, setDentition] = useState<Dentition>("permanent");

  useEffect(() => {
    if (!user) return;
    getToothMarks(user.id).then(setMarks);
    // children under six still have only their primary teeth
    if (user.birthDate && ageFromIso(user.birthDate) < 6) setDentition("primary");
  }, [user]);

  if (!ready || !user) return null;

  async function signOut() {
    await logout();
    setUser(null);
    router.replace("/login");
  }
  async function reset() {
    if (!window.confirm("همهٔ اطلاعات آزمایشی ذخیره‌شده در این مرورگر پاک می‌شود. ادامه می‌دهید؟")) return;
    await resetDemo();
    setUser(null);
    router.replace("/login");
  }

  const shown = sample ? SAMPLE_MARKS : marks;
  const age = user.birthDate ? ageFromIso(user.birthDate) : null;

  return (
    <div className="min-h-screen bg-plum-50 pb-24 lg:pb-12">
      <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo size={40} />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold sm:text-base">
              <span className="sm:hidden">دریای نور</span>
              <span className="hidden sm:inline">{CLINIC_NAME}</span>
            </p>
            <p className="text-xs text-muted">مشاورهٔ آنلاین</p>
          </div>
          <BetaTag />
          <nav className="mr-auto hidden gap-1 lg:flex" aria-label="بخش‌های صفحه">
            {NAV.map(([href, label]) => (
              <a key={href} href={href} className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-plum-50 hover:text-plum-600">
                {label}
              </a>
            ))}
          </nav>
          <button type="button" onClick={signOut} className="btn btn-quiet mr-auto text-sm lg:mr-0">
            خروج
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-6 sm:px-6">
        <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
          <div className="rounded-3xl bg-white p-6 sm:p-7">
            <h1 className="text-2xl font-extrabold">سلام {user.firstName}، خوش آمدید</h1>
            <p className="mt-1 text-muted">وضعیت دندان‌ها، پرونده‌ها و مدارک شما در این صفحه جمع می‌شود.</p>
            <ol className="mt-6 grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-6">
              {PROCESS.map((label, i) => {
                const state = i === 0 ? "done" : i === 1 ? "current" : "todo";
                return (
                  <li key={label} className="text-center" aria-current={state === "current" ? "step" : undefined}>
                    <span className={`mx-auto grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${state === "done" ? "bg-plum-600 text-white" : state === "current" ? "border-2 border-plum-600 bg-plum-50 text-plum-600" : "border border-line text-muted"}`}>
                      {state === "done" ? "✓" : toFa(i + 1)}
                    </span>
                    <span className={`mt-1.5 block text-xs leading-5 ${state === "todo" ? "text-muted" : "font-semibold text-ink"}`}>{label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
          <ConsultantStatus user={user} />
        </section>

        <section id="chart" className="rounded-3xl bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <h2 className="text-xl font-extrabold">نمودار دندان‌های شما</h2>
            <div className="mr-auto flex flex-wrap items-center gap-3">
              <div className="flex rounded-xl bg-plum-50 p-1 text-sm font-semibold" role="group" aria-label="نوع دندان‌ها">
                {(
                  [
                    ["permanent", "دندان‌های دائمی"],
                    ["primary", "دندان‌های شیری"],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={dentition === id} onClick={() => setDentition(id)} className={`rounded-lg px-3 py-1.5 transition-colors ${dentition === id ? "bg-white text-plum-600 shadow-sm" : "text-muted"}`}>
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-muted">
                <input type="checkbox" className="h-4 w-4 accent-plum-600" checked={sample} onChange={(e) => setSample(e.target.checked)} />
                نمایش نمونهٔ پرشده
              </label>
            </div>
          </div>

          {sample ? (
            <p className="mt-4 rounded-xl bg-gold-100 px-4 py-3 text-sm leading-7 text-ink">این یک نمونهٔ ساختگی برای آشنایی با نمودار است و به پروندهٔ شما مربوط نیست.</p>
          ) : (
            marks.length === 0 && (
              <p className="mt-4 rounded-xl bg-plum-50 px-4 py-3 text-sm leading-7 text-ink">
                <span className="font-bold">هنوز اطلاعاتی ثبت نشده است؛ در انتظار ثبت اطلاعات جدید.</span> پس از تماس مشاور و معاینهٔ دندانپزشک، وضعیت هر دندان روی همین نمودار نشان داده می‌شود.
              </p>
            )
          )}

          <div className="mt-6">
            <ToothChart marks={dentition === "permanent" ? shown : sample ? [] : shown} dentition={dentition} />
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-3">
          <Panel id="cases" title="پرونده‌ها" className="lg:col-span-2">
            <Empty title="هنوز پرونده‌ای ندارید" text="مشاور پس از تماس، مشکل شما را ثبت می‌کند و اولین پرونده را باز می‌کند. هر مشکل، پروندهٔ جداگانه با پزشکان و نوبت‌های خودش دارد." />
          </Panel>
          <Panel title="نوبت بعدی">
            <Empty title="نوبتی ثبت نشده است" text="زمان تماس صوتی یا تصویری با دندانپزشک اینجا نمایش داده می‌شود." />
          </Panel>
          <Panel title="طرح‌های درمان">
            <Empty title="طرح درمانی صادر نشده است" text="دندانپزشک پس از مشاوره، درمان‌های پیشنهادی و هزینهٔ تقریبی هر کدام را به تومان ثبت می‌کند." />
          </Panel>
          <Panel id="media" title="تصاویر و مدارک">
            <Empty title="فایلی بارگذاری نشده است" text="عکس‌ها، رادیوگرافی‌ها و مدارکی که در طول درمان بارگذاری می‌شوند، همه در این بخش می‌مانند." />
          </Panel>
          <Panel title="گفت‌وگوها">
            <Empty title="گفت‌وگویی آغاز نشده است" text="پس از رزرو نوبت، گفت‌وگوی مستقیم با دندانپزشک شما باز می‌شود." />
          </Panel>
          <Panel title="پرداخت‌ها">
            <Empty title="پرداختی ثبت نشده است" text="هزینهٔ مشاوره و پرداخت‌های ثبت‌شده توسط کلینیک را اینجا می‌بینید." />
          </Panel>
          <Panel id="account" title="حساب کاربری" className="lg:col-span-2">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <Row label="نام و نام خانوادگی" value={`${user.firstName} ${user.lastName}`} />
              <Row label="شماره موبایل" value={<span dir="ltr">{formatMobile(user.mobile)}</span>} />
              <Row label="تاریخ تولد" value={user.birthDate ? `${formatJalali(user.birthDate)}${age !== null ? ` (${toFa(age)} ساله)` : ""}` : "ثبت نشده"} />
              <Row label="جنسیت" value={user.gender === "female" ? "زن" : "مرد"} />
              <Row label="کد ملی" value={user.nationalId ? <span dir="ltr">{toFa(user.nationalId)}</span> : "ثبت نشده"} />
              <Row label="تاریخ عضویت" value={formatJalali(user.createdAt)} />
            </dl>
            <div className="mt-6 border-t border-line pt-4">
              <button type="button" onClick={reset} className="text-sm font-semibold text-muted underline underline-offset-4 hover:text-danger">
                پاک کردن اطلاعات آزمایشی این مرورگر
              </button>
            </div>
          </Panel>
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-white lg:hidden" aria-label="بخش‌های صفحه">
        {NAV.map(([href, label]) => (
          <a key={href} href={href} className="px-1 py-3.5 text-center text-xs font-semibold text-muted active:bg-plum-50 active:text-plum-600">
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}

function ConsultantStatus({ user }: { user: User }) {
  const deadline = user.queuedAt ? new Date(user.queuedAt).getTime() + CONSULTANT_PROMISE_MINUTES * 60_000 : 0;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [deadline]);
  const mm = left === null ? "--" : String(Math.floor(left / 60)).padStart(2, "0");
  const ss = left === null ? "--" : String(left % 60).padStart(2, "0");
  return (
    <div className="rounded-3xl bg-plum-600 p-6 text-white sm:p-7">
      <h2 className="text-lg font-bold">مشاور شما</h2>
      {left === 0 ? (
        <p className="mt-3 leading-8 text-plum-100">مشاور به‌زودی با شما تماس می‌گیرد. اگر تماسی دریافت نکردید، با کلینیک تماس بگیرید.</p>
      ) : (
        <>
          <p className="mt-2 leading-8 text-plum-100">در صف تماس هستید. مشاور کلینیک حداکثر تا این زمان با شما تماس می‌گیرد:</p>
          <p dir="ltr" className="mt-3 text-right text-5xl font-extrabold tabular-nums tracking-wider text-gold-300" role="timer" aria-label="زمان باقی‌مانده تا تماس مشاور">
            {toFa(mm)}:{toFa(ss)}
          </p>
        </>
      )}
      <p className="mt-4 text-sm leading-7 text-plum-200">در این نسخه، مشاور ثبت مشکل، بارگذاری عکس‌ها و رزرو نوبت را برای شما انجام می‌دهد.</p>
    </div>
  );
}

function Panel({ id, title, className = "", children }: { id?: string; title: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={`rounded-3xl bg-white p-6 sm:p-7 ${className}`}>
      <h2 className="text-lg font-extrabold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="border-r-2 border-plum-200 pr-4">
      <p className="font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm leading-7 text-muted">{text}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}
