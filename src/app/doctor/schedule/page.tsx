"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { useSession } from "@/components/SessionProvider";
import { PageHeader, Switch } from "@/components/ui";
import { ApiError, setMyHours, type DayHours } from "@/lib/api";
import { SLOT_MINUTES } from "@/lib/case-meta";
import { WEEKDAYS, formatToman, toFa } from "@/lib/format";
import { Loading } from "@/components/Loading";
import Spinner from "@/components/Spinner";

// the Iranian week starts on Saturday
const ORDER = [6, 0, 1, 2, 3, 4, 5];
const TIMES = Array.from({ length: 35 }, (_, i) => {
  const m = 6 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

export default function SchedulePage() {
  const { user, setUser } = useSession();
  const [hours, setHours] = useState<DayHours[]>(user?.hours ?? []);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const change = (next: DayHours[]) => {
    setHours(next);
    setSaved(false);
    setError(null);
  };
  const slots = useMemo(() => hours.reduce((n, h) => n + Math.max(0, Math.floor((minutes(h.to) - minutes(h.from)) / SLOT_MINUTES)), 0), [hours]);

  async function save() {
    setBusy(true);
    try {
      setUser(await setMyHours(hours));
      setSaved(true);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ذخیره انجام نشد.");
    }
    setBusy(false);
  }

  if (!user) return <Loading />;
  return (
    <>
      <PageHeader title="ساعات کاری" text="اکانت منیجرهای کلینیک فقط در این ساعت‌ها برای شما نوبت مشاوره رزرو می‌کنند." />

      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
        <ul className="divide-y divide-line">
          {ORDER.map((day) => {
            const ranges = hours.map((h, index) => ({ h, index })).filter((x) => x.h.day === day);
            const on = ranges.length > 0;
            return (
              <li key={day} className="flex flex-wrap items-start gap-x-6 gap-y-3 py-4" data-day={day}>
                <div className="w-32 pt-1.5">
                  <Switch label={WEEKDAYS[day]} checked={on} onChange={(v) => change(v ? [...hours, { day, from: "10:00", to: "14:00" }] : hours.filter((h) => h.day !== day))} />
                </div>
                {!on ? (
                  <p className="pt-2 text-sm text-faint">تعطیل</p>
                ) : (
                  <div className="space-y-2">
                    {ranges.map(({ h, index }) => (
                      <div key={index} className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted">از</span>
                        <TimeSelect label={`شروع ${WEEKDAYS[day]}`} value={h.from} onChange={(from) => change(hours.map((x, i) => (i === index ? { ...x, from } : x)))} />
                        <span className="text-muted">تا</span>
                        <TimeSelect label={`پایان ${WEEKDAYS[day]}`} value={h.to} onChange={(to) => change(hours.map((x, i) => (i === index ? { ...x, to } : x)))} />
                        {ranges.length > 1 && (
                          <button type="button" aria-label="حذف این بازه" onClick={() => change(hours.filter((_, i) => i !== index))} className="grid h-10 w-10 place-items-center rounded-full text-faint hover:bg-raised hover:text-danger">
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    ))}
                    {ranges.length < 3 && (
                      <button type="button" onClick={() => change([...hours, { day, from: "16:00", to: "19:00" }])} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[0.8125rem] font-medium text-muted hover:bg-raised hover:text-ink">
                        <Plus size={14} />
                        بازهٔ دیگر در همین روز
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-line pt-5">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            {busy && <Spinner />}{busy ? "در حال ذخیره…" : "ذخیرهٔ ساعات کاری"}
          </button>
          {saved && <span className="inline-flex items-center gap-1.5 text-sm text-ink"><Check size={16} className="text-emerald-600" />ذخیره شد.</span>}
          <p className="text-sm text-muted">
            {toFa(slots)} نوبت {toFa(SLOT_MINUTES)} دقیقه‌ای در هفته
          </p>
        </div>
        <p className="mt-3 text-[0.8125rem] leading-6 text-faint">تغییر ساعات کاری، نوبت‌هایی را که قبلاً رزرو شده‌اند لغو نمی‌کند.</p>
      </section>

      <section className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
        <div>
          <h2 className="font-medium">هزینهٔ مشاوره</h2>
          <p className="text-sm text-muted">هزینهٔ هر نوبت مشاوره با شما. این مبلغ را مدیریت کلینیک تعیین می‌کند.</p>
        </div>
        <p className="ms-auto text-xl font-medium tabular-nums text-ink">{formatToman(user.fee ?? 0)}</p>
      </section>
    </>
  );
}

function TimeSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <select aria-label={label} dir="ltr" className="field !w-auto !px-3 !py-2 text-sm tabular-nums" value={value} onChange={(e) => onChange(e.target.value)}>
      {TIMES.map((t) => (
        <option key={t} value={t}>
          {toFa(t)}
        </option>
      ))}
    </select>
  );
}
