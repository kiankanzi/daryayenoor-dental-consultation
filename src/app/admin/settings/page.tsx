"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/SessionProvider";
import { PageHeader } from "@/components/ui";
import { useMode } from "@/components/useMode";
import { ApiError, getClinicInfo, resetDemo, setClinicInfo, type ClinicInfo } from "@/lib/api";
import Spinner from "@/components/Spinner";

export default function SettingsPage() {
  const router = useRouter();
  const { setUser } = useSession();
  const mode = useMode();
  const [info, setInfo] = useState<ClinicInfo | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getClinicInfo().then(setInfo);
  }, []);

  if (!info) return <PageHeader title="تنظیمات" />;
  const set = (key: keyof ClinicInfo) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setInfo({ ...info, [key]: e.target.value });
    setSaved(false);
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      setInfo(await setClinicInfo(info!));
      setSaved(true);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ذخیره انجام نشد.");
    }
    setBusy(false);
  }

  async function reset() {
    const where = mode?.server ? "همهٔ داده‌های آزمایشی روی سرور، برای همهٔ کاربران، پاک می‌شود" : "همهٔ داده‌های آزمایشی این مرورگر پاک می‌شود";
    if (!window.confirm(`${where}: بیماران، مشاوره‌ها، نوبت‌ها، فایل‌ها، کارکنان افزوده‌شده و تنظیمات. ادامه می‌دهید؟`)) return;
    try {
      await resetDemo();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "پاک کردن داده‌ها انجام نشد.");
      return;
    }
    setUser(null);
    router.replace("/login");
  }

  return (
    <>
      <PageHeader title="تنظیمات" text="اطلاعات کلینیک که بیماران در صفحهٔ ورود می‌بینند." />

      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">اطلاعات تماس کلینیک</h2>
        <p className="mt-1 text-sm text-muted">هر موردی که خالی بماند در صفحهٔ ورود نمایش داده نمی‌شود.</p>
        <form onSubmit={save} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            تلفن کلینیک
            <input className="field mt-2 text-left" dir="ltr" name="phone" inputMode="tel" value={info.phone} onChange={set("phone")} placeholder="۰۲۱-۱۲۳۴۵۶۷۸" />
          </label>
          <label className="block text-sm font-semibold">
            شمارهٔ پروانهٔ کلینیک
            <input className="field mt-2" name="licence" value={info.licence} onChange={set("licence")} />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            نشانی
            <textarea className="field mt-2 min-h-20" name="address" value={info.address} onChange={set("address")} />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            ساعات پاسخ‌گویی
            <input className="field mt-2" name="hours" value={info.hours} onChange={set("hours")} placeholder="مثلاً: شنبه تا چهارشنبه، ۹ تا ۲۰" />
          </label>
          {error && (
            <p role="alert" className="text-sm text-danger sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy && <Spinner />}{busy ? "در حال ذخیره…" : "ذخیره"}
            </button>
            {saved && <span className="text-sm font-semibold text-emerald-700">ذخیره شد.</span>}
          </div>
        </form>
      </section>

      {/* wiping the data is for trying the app out: it is gone once login codes go out by SMS */}
      {mode && (!mode.server || mode.codeOnScreen) && (
        <section className="card border-note bg-note/40 p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">{mode.server ? "حالت آزمایشی" : "نسخهٔ نمایشی"}</h2>
          <p className="mt-1 text-sm leading-7 text-muted">
            {mode.server
              ? "سرویس پیامک هنوز وصل نشده است: کد ورود روی صفحه نشان داده می‌شود و هر کسی با داشتن نشانی سایت می‌تواند با هر شماره‌ای وارد شود. تا آن زمان فقط اطلاعات آزمایشی وارد کنید؛ با فعال شدن ورود پیامکی، همهٔ داده‌های آزمایشی خودبه‌خود پاک می‌شود."
              : "در این نسخه همهٔ داده‌ها فقط در همین مرورگر نگه داشته می‌شود. برای شروع دوباره از حالت اولیه، داده‌ها را پاک کنید."}
          </p>
          {mode.smsIncomplete && (
            <p role="alert" className="mt-3 rounded-xl bg-white px-4 py-3 text-sm leading-7 text-danger" data-sms-incomplete>
              تنظیمات پیامک روی سرور ناقص است، برای همین ورود پیامکی هنوز فعال نشده است. هر سه مقدار SMSIR_API_KEY، SMSIR_TEMPLATE_ID و ADMIN_MOBILE (شمارهٔ موبایل مدیر) باید تنظیم شود.
            </p>
          )}
          <button type="button" data-reset className="btn mt-4 border border-danger/30 bg-white text-sm text-danger hover:bg-red-50" onClick={reset}>
            پاک کردن همهٔ داده‌های آزمایشی
          </button>
        </section>
      )}
    </>
  );
}
