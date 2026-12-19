"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, MessageSquareText, Video } from "lucide-react";
import { useSession } from "@/components/SessionProvider";
import { PageHeader, Switch } from "@/components/ui";
import { useMode } from "@/components/useMode";
import { ApiError, getClinicInfo, setClinicInfo, setVideoCalls, type ClinicInfo } from "@/lib/api";
import { attempt } from "@/components/Toast";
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
        <h2 className="text-lg font-semibold">اطلاعات تماس کلینیک</h2>
        <p className="mt-1 text-sm text-muted">هر موردی که خالی بماند در صفحهٔ ورود نمایش داده نمی‌شود.</p>
        <form onSubmit={save} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            تلفن کلینیک
            <input className="field mt-2 text-end" dir="ltr" name="phone" inputMode="tel" value={info.phone} onChange={set("phone")} placeholder="۰۲۱-۱۲۳۴۵۶۷۸" />
          </label>
          <label className="block text-sm font-medium">
            شمارهٔ پروانهٔ کلینیک
            <input className="field mt-2" name="licence" value={info.licence} onChange={set("licence")} />
          </label>
          <label className="block text-sm font-medium sm:col-span-2">
            نشانی
            <textarea className="field mt-2 min-h-20" name="address" value={info.address} onChange={set("address")} />
          </label>
          <label className="block text-sm font-medium sm:col-span-2">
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
            {saved && <span className="inline-flex items-center gap-1.5 text-sm text-ink"><Check size={16} className="text-emerald-600" />ذخیره شد.</span>}
          </div>
        </form>
      </section>

      <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties} data-video-setting>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Video size={22} className="shrink-0 text-faint" />
          <h2 className="text-lg font-semibold">تماس تصویری</h2>
          <div className="ms-auto">
            <Switch checked={!!info.videoCalls} name="تماس تصویری" label={info.videoCalls ? "فعال" : "غیرفعال"} onChange={(on) => attempt(async () => {
              // only this setting: contact details being edited in the form above stay as they are
              const saved = await setVideoCalls(on);
              setInfo((i) => (i ? { ...i, videoCalls: saved.videoCalls } : saved));
            })} />
          </div>
        </div>
        <p className="mt-2 text-sm leading-7 text-muted">
          {info.videoCalls
            ? "اکانت منیجر هنگام رزرو نوبت می‌تواند تماس تلفنی یا تصویری را انتخاب کند. تماس تصویری در اتاق تماس برنامه انجام می‌شود."
            : "نوبت‌ها فقط به‌صورت تماس تلفنی رزرو می‌شوند: پزشک در زمان نوبت با شمارهٔ موبایل بیمار تماس می‌گیرد و اتاق تماس در برنامه به کار نمی‌رود."}{" "}
          با غیرفعال کردن، تماس‌های تصویری آینده تلفنی می‌شوند و به بیمار و پزشک اطلاع داده می‌شود.
        </p>
      </section>

      <Link href="/admin/sms" className="card flex items-center gap-4 p-5 transition-colors hover:border-line-strong sm:p-6" style={{ "--i": 3 } as CSSProperties}>
        <MessageSquareText size={22} className="shrink-0 text-faint" />
        <span className="min-w-0">
          <span className="block font-medium">پیامک‌ها</span>
          <span className="block text-sm leading-7 text-muted">متن قالب‌های پیامک برای sms.ir، وضعیت تنظیم هر کدام، و پیامک‌های فرستاده‌شده.</span>
        </span>
        <ChevronLeft size={18} className="ms-auto shrink-0 text-muted" />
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
