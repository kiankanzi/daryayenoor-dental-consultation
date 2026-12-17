"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, MessageSquareText } from "lucide-react";
import { useSession } from "@/components/SessionProvider";
import { PageHeader } from "@/components/ui";
import { useMode } from "@/components/useMode";
import { ApiError, getClinicInfo, setClinicInfo, type ClinicInfo } from "@/lib/api";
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

      <Link href="/admin/sms" className="card flex items-center gap-4 p-5 transition-[box-shadow,border-color] duration-200 hover:border-brand-200 hover:shadow-(--shadow-lift) sm:p-6" style={{ "--i": 2 } as CSSProperties}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <MessageSquareText size={22} />
        </span>
        <span className="min-w-0">
          <span className="block font-bold">پیامک‌ها</span>
          <span className="block text-sm leading-7 text-muted">متن قالب‌های پیامک برای sms.ir، وضعیت تنظیم هر کدام، و پیامک‌های فرستاده‌شده.</span>
        </span>
        <ChevronLeft size={18} className="mr-auto shrink-0 text-muted" />
      </Link>

      {/* the SMS settings are half done on the server: say what is missing */}
      {mode?.smsIncomplete && (
        <p role="alert" className="card p-5 text-sm leading-7 text-danger sm:p-6" data-sms-incomplete>
          تنظیمات پیامک روی سرور ناقص است، برای همین ورود پیامکی هنوز فعال نشده است. هر سه مقدار SMSIR_API_KEY، SMSIR_TEMPLATE_ID و ADMIN_MOBILE (شمارهٔ موبایل مدیران) باید تنظیم شود.
        </p>
      )}
    </>
  );
}
