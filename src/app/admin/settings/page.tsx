"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/SessionProvider";
import { PageHeader } from "@/components/ui";
import { ApiError, getClinicInfo, resetDemo, setClinicInfo, type ClinicInfo } from "@/lib/api";

export default function SettingsPage() {
  const router = useRouter();
  const { setUser } = useSession();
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
    if (!window.confirm("همهٔ داده‌های آزمایشی این مرورگر پاک می‌شود: بیماران، پرونده‌ها، نوبت‌ها، فایل‌ها، کارکنان افزوده‌شده و تنظیمات. ادامه می‌دهید؟")) return;
    await resetDemo();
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
            <input className="field mt-2 text-left" dir="ltr" name="phone" inputMode="tel" value={info.phone} onChange={set("phone")} placeholder="021-12345678" />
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
              {busy ? "در حال ذخیره…" : "ذخیره"}
            </button>
            {saved && <span className="text-sm font-semibold text-emerald-700">ذخیره شد.</span>}
          </div>
        </form>
      </section>

      <section className="card border-note bg-note/40 p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">نسخهٔ آزمایشی</h2>
        <p className="mt-1 text-sm leading-7 text-muted">در این نسخه همهٔ داده‌ها فقط در همین مرورگر نگه داشته می‌شود. برای شروع دوباره از حالت اولیه، داده‌ها را پاک کنید.</p>
        <button type="button" className="btn mt-4 border border-danger/30 bg-white text-sm text-danger hover:bg-red-50" onClick={reset}>
          پاک کردن همهٔ داده‌های آزمایشی
        </button>
      </section>
    </>
  );
}
