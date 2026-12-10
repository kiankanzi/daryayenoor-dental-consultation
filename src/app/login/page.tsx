"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, OTP_LENGTH, requestOtp, verifyOtp } from "@/lib/api";
import { formatMobile, toEn, toFa } from "@/lib/format";
import { useSession, useStage } from "@/components/SessionProvider";
import { ArchDrawing, BetaTag, CLINIC_NAME, CLINIC_SITE, Logo } from "@/components/Brand";

const STEPS = ["با شماره موبایل ثبت‌نام می‌کنید.", "مشاور کلینیک حداکثر تا ۳۰ دقیقه با شما تماس می‌گیرد و پرونده‌تان را تشکیل می‌دهد.", "با دندانپزشک متخصص تماس تصویری می‌گیرید و طرح درمان خود را دریافت می‌کنید."];

export default function LoginPage() {
  const ready = useStage("guest");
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
      router.replace(user.profileCompletedAt ? "/home" : "/onboarding");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ورود انجام نشد. دوباره تلاش کنید.");
      setBusy(false);
    }
  }

  function onCodeChange(raw: string) {
    const v = toEn(raw).replace(/\D/g, "").slice(0, OTP_LENGTH);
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

  if (!ready) return null;

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* brand side */}
      <aside className="relative overflow-hidden bg-plum-800 px-6 py-8 text-white sm:px-10 lg:flex lg:flex-col lg:px-14 lg:py-12">
        <ArchDrawing className="pointer-events-none absolute -left-24 top-1/2 hidden h-[125%] -translate-y-1/2 text-gold-300/15 lg:block" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-14 w-16 place-items-center rounded-2xl bg-white">
            <Logo size={48} />
          </span>
          <div>
            <p className="text-lg font-bold leading-7">{CLINIC_NAME}</p>
            <a href={`https://${CLINIC_SITE}`} target="_blank" rel="noreferrer" dir="ltr" className="text-sm text-plum-200 underline-offset-4 hover:underline">
              {CLINIC_SITE}
            </a>
          </div>
        </div>
        <div className="relative mt-8 max-w-md lg:my-auto">
          <h1 className="text-3xl font-extrabold leading-[1.5] lg:text-[2.6rem] lg:leading-[1.45]">مشاورهٔ دندانپزشکی، بدون مراجعه به کلینیک</h1>
          <ol className="mt-6 hidden space-y-4 lg:block">
            {STEPS.map((s, i) => (
              <li key={i} className="flex gap-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-gold-300/60 text-sm font-bold text-gold-300">{toFa(i + 1)}</span>
                <span className="leading-8 text-plum-100">{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative mt-6 hidden lg:block">
          <BetaTag onDark />
        </div>
      </aside>

      {/* form side */}
      <main className="flex items-start justify-center px-6 py-10 sm:px-10 lg:items-center">
        <div className="w-full max-w-sm">
          {!mobile ? (
            <form onSubmit={submitMobile} noValidate>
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
                placeholder="09123456789"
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
                {busy ? "در حال ارسال…" : "دریافت کد تأیید"}
              </button>
              <p className="mt-6 text-sm leading-7 text-muted">اگر قبلاً ثبت‌نام کرده‌اید، با همین شماره وارد پروندهٔ خود می‌شوید.</p>
            </form>
          ) : (
            <form onSubmit={submitCode} noValidate>
              <h2 className="text-2xl font-extrabold">کد تأیید را وارد کنید</h2>
              <p className="mt-2 text-muted">
                کد {toFa(OTP_LENGTH)} رقمی به شمارهٔ{" "}
                <span dir="ltr" className="font-semibold text-ink">
                  {formatMobile(mobile)}
                </span>{" "}
                پیامک شد.
              </p>

              {demoCode && (
                <div className="mt-5 rounded-2xl border border-gold-300 bg-gold-100 p-4" role="status">
                  <p className="text-xs font-semibold text-gold-600">پیامک شبیه‌سازی‌شده</p>
                  <p className="mt-1 text-ink">
                    دریای نور: کد ورود شما{" "}
                    <button type="button" className="rounded-md bg-white px-2 py-0.5 font-bold tracking-widest text-plum-600" onClick={() => onCodeChange(demoCode)} title="وارد کردن کد">
                      {toFa(demoCode)}
                    </button>
                  </p>
                  <p className="mt-2 text-xs leading-6 text-muted">این نسخهٔ نمایشی پیامک واقعی نمی‌فرستد؛ در نسخهٔ اصلی این کد فقط به تلفن شما پیامک می‌شود.</p>
                </div>
              )}

              <label htmlFor="code" className="mt-6 block text-sm font-semibold">
                کد تأیید
              </label>
              <input
                id="code"
                ref={codeRef}
                className="field mt-2 text-center text-2xl font-bold tracking-[0.5em]"
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={OTP_LENGTH}
                value={toFa(code)}
                onChange={(e) => onCodeChange(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
              />
              {error && (
                <p id="login-error" role="alert" className="mt-2 text-sm text-danger">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn-primary mt-6 w-full" disabled={busy || code.length !== OTP_LENGTH}>
                {busy ? "در حال بررسی…" : "تأیید و ورود"}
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
          <div className="mt-10 lg:hidden">
            <BetaTag />
          </div>
        </div>
      </main>
    </div>
  );
}
