"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, CONSULTANT_PROMISE_MINUTES, OTP_LENGTH, displayName, getClinicInfo, listDemoAccounts, requestOtp, verifyOtp, type ClinicInfo, type Role } from "@/lib/api";
import { formatMobile, toEn, toFa } from "@/lib/format";
import { AREA_HOME, areaOf, useArea, useSession } from "@/components/SessionProvider";
import { ArchDrawing, BetaTag, CLINIC_NAME, CLINIC_SITE, Logo } from "@/components/Brand";
import { Loading } from "@/components/Loading";
import Spinner from "@/components/Spinner";

const STEPS = ["با شماره موبایل ثبت‌نام می‌کنید.", `اکانت منیجر کلینیک حداکثر تا ${toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه با شما تماس می‌گیرد و پرونده‌تان را تشکیل می‌دهد.`, "با دندانپزشک متخصص تماس تصویری می‌گیرید و طرح درمان خود را دریافت می‌کنید."];

export default function LoginPage() {
  const ready = useArea("guest");
  const router = useRouter();
  const { setUser } = useSession();
  const [mobileInput, setMobileInput] = useState("");
  const [mobile, setMobile] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  // counts failed checks so the code boxes shake again on every wrong attempt
  const [shakes, setShakes] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (mobile) codeRef.current?.focus();
  }, [mobile]);

  async function send(target: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await requestOtp(target);
      setMobile(res.mobile);
      setDemoCode(res.demoCode);
      setResendIn(res.resendIn);
      setCode("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ارسال کد انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (!mobile) return;
    setBusy(true);
    setError(null);
    try {
      const user = await verifyOtp(mobile, value);
      setUser(user);
      router.replace(AREA_HOME[areaOf(user)]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ورود انجام نشد. دوباره تلاش کنید.");
      setShakes((n) => n + 1);
      setCode("");
      setBusy(false);
      requestAnimationFrame(() => codeRef.current?.focus());
    }
  }

  function onCodeChange(raw: string) {
    const v = toEn(raw).replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (v) setError(null);
    setCode(v);
    if (v.length === OTP_LENGTH && !busy) verify(v);
  }

  const submitMobile = (e: FormEvent) => {
    e.preventDefault();
    send(mobileInput);
  };
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    verify(code);
  };

  if (!ready) return <Loading full />;

  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-1">
      {/* brand side */}
      <aside className="relative overflow-hidden bg-brand-50 px-6 py-7 sm:px-10 lg:flex lg:flex-col lg:px-14 lg:py-12">
        <ArchDrawing className="pointer-events-none absolute -left-44 top-1/2 hidden h-[94%] -translate-y-1/2 text-brand-200 lg:block" />
        <div className="relative flex items-center gap-3">
          <Logo size={48} />
          <div>
            <p className="text-lg font-bold leading-7">{CLINIC_NAME}</p>
            <a href={`https://${CLINIC_SITE}`} target="_blank" rel="noreferrer" dir="ltr" className="text-sm text-muted underline-offset-4 hover:text-brand-600 hover:underline">
              {CLINIC_SITE}
            </a>
          </div>
          <span className="mr-auto">
            <BetaTag />
          </span>
        </div>
        <div className="relative mt-6 max-w-md lg:my-auto lg:max-w-sm">
          <h1 className="rise text-2xl font-extrabold leading-[1.6] lg:text-[2.25rem] lg:leading-[1.55]">مشاورهٔ دندانپزشکی، بدون مراجعه به کلینیک</h1>
          <ol className="mt-8 hidden space-y-5 lg:block">
            {STEPS.map((s, i) => (
              <li key={i} className="rise flex gap-4" style={{ "--i": i + 2 } as CSSProperties}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-sm font-bold text-brand-600 shadow-sm ring-1 ring-brand-100">{toFa(i + 1)}</span>
                <span className="leading-8 text-muted">{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <ClinicContact className="relative hidden lg:block" />
      </aside>

      {/* form side */}
      <main className="flex items-start justify-center bg-white px-6 py-10 sm:px-10 lg:items-center">
        <div className="w-full max-w-sm">
          {!mobile ? (
            <form key="mobile" onSubmit={submitMobile} noValidate className="rise">
              <h2 className="text-2xl font-extrabold">ورود یا ثبت‌نام</h2>
              <p className="mt-2 text-muted">شماره موبایل خود را وارد کنید تا کد تأیید برایتان پیامک شود.</p>
              <label htmlFor="mobile" className="mt-7 block text-sm font-semibold">
                شماره موبایل
              </label>
              <input
                id="mobile"
                className="field mt-2 text-left tracking-wider"
                dir="ltr"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                value={mobileInput}
                onChange={(e) => setMobileInput(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
                autoFocus
              />
              {error && (
                <p id="login-error" role="alert" className="mt-2 text-sm text-danger">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn-primary mt-6 w-full" disabled={busy || !mobileInput.trim()}>
                {busy && <Spinner />}{busy ? "در حال ارسال…" : "دریافت کد تأیید"}
              </button>
              <p className="mt-6 text-sm leading-7 text-muted">اگر قبلاً ثبت‌نام کرده‌اید، با همین شماره وارد پروندهٔ خود می‌شوید.</p>
              <ClinicContact className="mt-6 lg:hidden" />
              <DemoAccounts onPick={setMobileInput} />
            </form>
          ) : (
            <form key="code" onSubmit={submitCode} noValidate className="rise">
              <h2 className="text-2xl font-extrabold">کد تأیید را وارد کنید</h2>
              <p className="mt-2 text-muted">
                کد {toFa(OTP_LENGTH)} رقمی به شمارهٔ{" "}
                <span dir="ltr" className="font-semibold text-ink">
                  {formatMobile(mobile)}
                </span>{" "}
                پیامک شد.
              </p>

              {demoCode && (
                <div className="mt-5 rise rounded-2xl bg-note p-4" role="status">
                  <p className="text-xs font-semibold text-note-ink">پیامک شبیه‌سازی‌شده</p>
                  <p className="mt-1 text-ink">
                    دریای نور: کد ورود شما{" "}
                    <button type="button" className="rounded-md bg-white px-2 py-0.5 font-bold tracking-widest text-brand-600" onClick={() => onCodeChange(demoCode)} title="وارد کردن کد">
                      {toFa(demoCode)}
                    </button>
                  </p>
                  <p className="mt-2 text-xs leading-6 text-muted">در حالت آزمایشی پیامک واقعی فرستاده نمی‌شود؛ پس از اتصال سرویس پیامک، این کد فقط به تلفن شما پیامک می‌شود.</p>
                </div>
              )}

              <label htmlFor="code" className="mt-6 block text-sm font-semibold">
                کد تأیید
              </label>
              <div key={shakes} className={`relative mt-2 ${shakes ? "shake" : ""}`} dir="ltr">
                <div className="grid grid-cols-5 gap-2.5" aria-hidden="true">
                  {Array.from({ length: OTP_LENGTH }, (_, i) => {
                    const active = focused && i === Math.min(code.length, OTP_LENGTH - 1);
                    return (
                      <span key={i} className={`grid h-14 place-items-center rounded-2xl border-[1.5px] bg-white text-2xl font-bold transition-[border-color,box-shadow] duration-200 ${error ? "border-danger" : active ? "border-brand-600 shadow-[0_0_0_4px_var(--color-brand-100)]" : code[i] ? "border-brand-300" : "border-line"}`}>
                        {code[i] && (
                          <span key={code[i] + i} className="pop">
                            {toFa(code[i])}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
                <input
                  id="code"
                  ref={codeRef}
                  className="absolute inset-0 h-full w-full cursor-text opacity-0"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={OTP_LENGTH}
                  value={code}
                  onChange={(e) => onCodeChange(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  aria-invalid={!!error}
                  aria-describedby={error ? "login-error" : undefined}
                />
              </div>
              {error && (
                <p id="login-error" role="alert" className="mt-2 text-sm text-danger">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn-primary mt-6 w-full" disabled={busy || code.length !== OTP_LENGTH}>
                {busy && <Spinner />}{busy ? "در حال بررسی…" : "تأیید و ورود"}
              </button>
              <div className="mt-3 flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setMobile(null);
                    setDemoCode(null);
                    setError(null);
                  }}
                >
                  تغییر شماره
                </button>
                <button type="button" className="btn btn-quiet" disabled={resendIn > 0 || busy} onClick={() => send(mobile)}>
                  {resendIn > 0 ? `ارسال دوباره تا ${toFa(resendIn)} ثانیهٔ دیگر` : "ارسال دوبارهٔ کد"}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

const ROLE_LABEL: Record<Role, string> = { admin: "مدیر", consultant: "اکانت منیجر", doctor: "پزشک", patient: "بیمار" };
const ROLE_ORDER: Role[] = ["patient", "consultant", "doctor", "admin"];

/** While login codes are shown on the screen: the clinic's people and their placeholder numbers, to try each panel. */
function DemoAccounts({ onPick }: { onPick: (mobile: string) => void }) {
  const [accounts, setAccounts] = useState<Awaited<ReturnType<typeof listDemoAccounts>>>([]);
  useEffect(() => {
    listDemoAccounts().then(setAccounts, () => {});
  }, []);
  if (accounts.length === 0) return null;
  const sorted = [...accounts].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  return (
    <details className="mt-4 rounded-2xl bg-note text-sm text-note-ink">
      <summary className="cursor-pointer px-4 py-3 font-semibold">حساب‌های آزمایشی برای دیدن هر پنل</summary>
      <ul className="space-y-1 px-2 pb-3">
        {sorted.map((a) => (
          <li key={a.id}>
            <button type="button" data-account={a.id} onClick={() => onPick(a.mobile)} className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-white">
              <span className="w-12 shrink-0 text-xs font-semibold">{ROLE_LABEL[a.role]}</span>
              <span className="min-w-0 flex-1 truncate font-semibold text-ink">{displayName(a)}</span>
              <span dir="ltr" className="tabular-nums text-brand-700">
                {toFa(a.mobile)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="px-4 pb-3 text-xs leading-6">این شماره‌ها موقت‌اند. روی هر نام بزنید تا شماره در کادر بالا قرار بگیرد.</p>
    </details>
  );
}

/** The clinic's contact details, once an admin has entered them. */
function ClinicContact({ className }: { className: string }) {
  const [info, setInfo] = useState<ClinicInfo | null>(null);
  useEffect(() => {
    getClinicInfo().then(setInfo);
  }, []);
  if (!info || !(info.phone || info.address || info.licence || info.hours)) return null;
  return (
    <dl className={`space-y-1 text-sm leading-7 text-muted ${className}`} data-clinic-contact>
      {info.phone && (
        <div className="flex gap-2">
          <dt className="shrink-0 font-semibold text-ink">تلفن:</dt>
          <dd dir="ltr">
            <a href={`tel:${info.phone.replace(/[^0-9+]/g, "")}`} className="hover:text-brand-600">
              {toFa(info.phone)}
            </a>
          </dd>
        </div>
      )}
      {info.hours && (
        <div className="flex gap-2">
          <dt className="shrink-0 font-semibold text-ink">ساعات پاسخ‌گویی:</dt>
          <dd>{info.hours}</dd>
        </div>
      )}
      {info.address && (
        <div className="flex gap-2">
          <dt className="shrink-0 font-semibold text-ink">نشانی:</dt>
          <dd>{info.address}</dd>
        </div>
      )}
      {info.licence && (
        <div className="flex gap-2">
          <dt className="shrink-0 font-semibold text-ink">شمارهٔ پروانه:</dt>
          <dd>{toFa(info.licence)}</dd>
        </div>
      )}
    </dl>
  );
}
