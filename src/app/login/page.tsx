"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, CONSULTANT_PROMISE_MINUTES, OTP_LENGTH, getClinicInfo, requestOtp, verifyOtp, type ClinicInfo } from "@/lib/api";
import { formatMobile, toEn, toFa } from "@/lib/format";
import { AREA_HOME, areaOf, useArea, useSession } from "@/components/SessionProvider";
import { ArchDrawing, CLINIC_NAME, CLINIC_SITE, Logo } from "@/components/Brand";
import Spinner from "@/components/Spinner";

const STEPS = ["با شماره موبایل ثبت‌نام می‌کنید.", `اکانت منیجر کلینیک حداکثر تا ${toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه با شما تماس می‌گیرد و مشکل شما را ثبت می‌کند.`, "با دندانپزشک تماس تصویری می‌گیرید و تشخیص و طرح درمان خود را دریافت می‌کنید."];

export default function LoginPage() {
  const ready = useArea("guest");
  const router = useRouter();
  const { setUser } = useSession();
  const [mobileInput, setMobileInput] = useState("");
  const [mobile, setMobile] = useState<string | null>(null);
  const [cameBack, setCameBack] = useState(false);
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

  // the form shows at once; someone already signed in is sent on as soon as that is known
  void ready;

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* the clinic, on wide screens: what happens after sign-in, over the dental arch drawn from the chart */}
      <aside className="relative hidden overflow-hidden border-e border-line bg-white px-14 pt-10 lg:flex lg:flex-col">
        <div className="flex items-center gap-3">
          <Logo size={48} />
          <div>
            <p className="font-semibold leading-7">{CLINIC_NAME}</p>
            <a href={`https://${CLINIC_SITE}`} target="_blank" rel="noreferrer" dir="ltr" className="text-sm text-faint underline-offset-4 hover:text-ink hover:underline">
              {CLINIC_SITE}
            </a>
          </div>
        </div>
        <div className="relative z-10 mt-[min(9vh,5rem)] max-w-md">
          <p className="eyebrow">مشاورهٔ آنلاین دندانپزشکی</p>
          <h1 className="mt-3 text-[2.125rem] font-semibold leading-[1.4]">مشاوره با دندانپزشک، بدون آمدن به کلینیک</h1>
          <ol className="mt-8 space-y-4">
            {STEPS.map((step, i) => (
              <li key={i} className="flex gap-3.5">
                <span className="nums mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm text-muted ring-1 ring-line-strong">{toFa(i + 1)}</span>
                <span className="leading-8 text-muted">{step}</span>
              </li>
            ))}
          </ol>
          <ClinicContact className="mt-8" />
        </div>
        {/* the upper arch rises from the foot of the panel, clear of the text; short screens leave it out */}
        <ArchDrawing className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-[min(36rem,68vh)] w-auto max-w-none translate-y-1/2 [@media(max-height:720px)]:hidden" />
      </aside>

      {/* the form */}
      <main className="flex min-h-screen flex-col px-5 pb-10 pt-8 sm:px-10 lg:min-h-0 lg:justify-center lg:py-12">
        <div className="mx-auto w-full max-w-[25rem]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo size={48} />
            <div>
              {/* on a phone the clinic's name is the page's heading; on a wide screen the side panel has it */}
              <h1 className="font-semibold leading-6">{CLINIC_NAME}</h1>
              <p className="text-sm text-faint">مشاورهٔ آنلاین دندانپزشکی</p>
            </div>
          </div>
          <div className="card p-6 sm:p-8">
          {!mobile ? (
            // the first view is there at once; it only fades in when someone comes back to it
            <form key="mobile" onSubmit={submitMobile} noValidate className={cameBack ? "fade" : undefined}>
              <h2 className="text-2xl font-semibold">ورود یا ثبت‌نام</h2>
              <p className="mt-2 text-muted">شماره موبایل خود را وارد کنید تا کد تأیید برایتان پیامک شود.</p>
              <label htmlFor="mobile" className="mt-6 block text-[0.9375rem] font-medium">
                شماره موبایل
              </label>
              <input
                id="mobile"
                className="field nums mt-2 text-end text-lg"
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
              <button type="submit" className="btn btn-primary mt-6 w-full !min-h-12" disabled={busy || !mobileInput.trim()}>
                {busy && <Spinner />}
                {busy ? "در حال ارسال…" : "دریافت کد تأیید"}
              </button>
              <p className="mt-5 text-sm leading-7 text-faint">اگر قبلاً ثبت‌نام کرده‌اید، با همین شماره وارد پروندهٔ خود می‌شوید.</p>
            </form>
          ) : (
            <form key="code" onSubmit={submitCode} noValidate className="rise">
              <h2 className="text-2xl font-semibold">کد تأیید را وارد کنید</h2>
              <p className="mt-2 text-muted">
                کد {toFa(OTP_LENGTH)} رقمی به شمارهٔ{" "}
                <span dir="ltr" className="font-medium text-ink">
                  {formatMobile(mobile)}
                </span>{" "}
                پیامک شد.
              </p>

              {demoCode && (
                <div className="mt-5 flex items-center gap-3 rounded-xl bg-note px-4 py-3" role="status">
                  <p className="min-w-0 flex-1 text-sm text-note-ink">
                    کد ورود شما
                    <span dir="ltr" className="nums ms-2 text-base font-semibold tracking-[0.2em] text-ink">
                      {toFa(demoCode)}
                    </span>
                  </p>
                  <button type="button" className="btn btn-line shrink-0 !px-3 !py-1.5 text-sm" onClick={() => onCodeChange(demoCode)}>
                    وارد کردن
                  </button>
                </div>
              )}

              <label htmlFor="code" className="mt-6 block text-[0.9375rem] font-medium">
                کد تأیید
              </label>
              <div key={shakes} className={`relative mt-2 ${shakes ? "shake" : ""}`} dir="ltr">
                <div className="grid grid-cols-5 gap-2.5" aria-hidden="true">
                  {Array.from({ length: OTP_LENGTH }, (_, i) => {
                    const active = focused && i === Math.min(code.length, OTP_LENGTH - 1);
                    return (
                      <span key={i} className={`grid h-14 place-items-center rounded-xl border bg-white text-2xl font-medium transition-[border-color,box-shadow] ${error ? "border-danger" : active ? "border-brand-600 shadow-[inset_0_0_0_1px_var(--color-brand-600)]" : "border-line-strong"}`}>
                        {code[i] && toFa(code[i])}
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
              <button type="submit" className="btn btn-primary mt-6 w-full !min-h-12" disabled={busy || code.length !== OTP_LENGTH}>
                {busy && <Spinner />}{busy ? "در حال بررسی…" : "تأیید و ورود"}
              </button>
              <div className="mt-3 flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setMobile(null);
                    setCameBack(true);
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
          <ol className="mt-8 space-y-4 lg:hidden">
            {STEPS.map((step, i) => (
              <li key={i} className="flex gap-3 text-[0.9375rem]">
                <span className="nums grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm text-muted ring-1 ring-line-strong">{toFa(i + 1)}</span>
                <span className="leading-7 text-muted">{step}</span>
              </li>
            ))}
          </ol>
          <ClinicContact className="mt-6 lg:hidden" />
        </div>
      </main>
    </div>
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
          <dt className="shrink-0 text-ink">تلفن:</dt>
          <dd dir="ltr">
            <a href={`tel:${info.phone.replace(/[^0-9+]/g, "")}`} className="underline-offset-4 hover:text-ink hover:underline">
              {toFa(info.phone)}
            </a>
          </dd>
        </div>
      )}
      {info.hours && (
        <div className="flex gap-2">
          <dt className="shrink-0 text-ink">ساعات پاسخ‌گویی:</dt>
          <dd>{info.hours}</dd>
        </div>
      )}
      {info.address && (
        <div className="flex gap-2">
          <dt className="shrink-0 text-ink">نشانی:</dt>
          <dd>{info.address}</dd>
        </div>
      )}
      {info.licence && (
        <div className="flex gap-2">
          <dt className="shrink-0 text-ink">شمارهٔ پروانه:</dt>
          <dd>{toFa(info.licence)}</dd>
        </div>
      )}
    </dl>
  );
}
