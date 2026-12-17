"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DATA_CHANGED, type CalendarDay } from "@/lib/api";
import { SLOT_MINUTES } from "@/lib/case-meta";
import { JALALI_MONTHS, WEEKDAYS, clinicTime, clinicWeekday, jalaliParts, toFa } from "@/lib/format";
import Spinner from "@/components/Spinner";

interface Props {
  /** the doctor's days in the booking window, free and booked */
  load: () => Promise<CalendarDay[]>;
  value: string | null;
  onChange: (start: string | null) => void;
}

// the week starts on Saturday: Saturday is day 6 of the clinic's clock, Friday day 5
const column = (weekday: number) => (weekday + 1) % 7;
const HEAD = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

/**
 * A doctor's calendar for the booking window: every day with how many times are free and how many
 * are booked, and for the chosen day every time, free or booked. Used to book an appointment and to
 * move one; it follows bookings made meanwhile by anyone.
 */
export default function BookingCalendar({ load, value, onChange }: Props) {
  const [days, setDays] = useState<CalendarDay[] | "failed" | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const loader = useRef(load);
  loader.current = load;

  const refresh = useCallback(() => {
    loader
      .current()
      .then((d) => setDays(d))
      .catch(() => setDays((v) => (Array.isArray(v) ? v : "failed")));
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener(DATA_CHANGED, refresh);
    return () => window.removeEventListener(DATA_CHANGED, refresh);
  }, [refresh]);

  // a chosen time that someone else has just taken is no longer chosen
  useEffect(() => {
    if (!value || !Array.isArray(days)) return;
    const still = days.some((d) => d.slots.some((s) => s.start === value && s.state === "free"));
    if (!still) onChange(null);
  }, [days, value, onChange]);

  const cells = useMemo(() => {
    if (!Array.isArray(days) || days.length === 0) return [];
    const lead = column(clinicWeekday(clinicTime(days[0].day, "12:00")));
    return [...Array.from({ length: lead }, () => null), ...days];
  }, [days]);

  if (days === null)
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted">
        <Spinner />
        تقویم پزشک در حال بارگذاری است…
      </div>
    );
  if (days === "failed")
    return (
      <p role="alert" className="text-sm text-danger">
        تقویم پزشک بارگذاری نشد.{" "}
        <button type="button" className="font-medium underline" onClick={refresh}>
          دوباره تلاش کنید
        </button>
      </p>
    );

  const chosen = days.find((d) => d.day === day);
  const firstMonth = jalaliParts(clinicTime(days[0].day, "12:00"));
  const lastMonth = jalaliParts(clinicTime(days[days.length - 1].day, "12:00"));

  return (
    <div className="space-y-5" data-calendar>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium">
            روز{" "}
            <span className="font-normal text-muted">
              ({JALALI_MONTHS[firstMonth.jm - 1]}
              {lastMonth.jm !== firstMonth.jm ? ` و ${JALALI_MONTHS[lastMonth.jm - 1]}` : ""} {toFa(lastMonth.jy)})
            </span>
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-faint">
            <li className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              زمان آزاد
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-line-strong" />
              رزروشده
            </li>
          </ul>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
          {HEAD.map((h) => (
            <span key={h} className="pb-1 text-[0.8125rem] text-faint">
              {h}
            </span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={`blank-${i}`} />;
            const free = d.slots.filter((s) => s.state === "free").length;
            const taken = d.slots.length - free;
            const j = jalaliParts(clinicTime(d.day, "12:00"));
            const on = day === d.day;
            return (
              <button
                key={d.day}
                type="button"
                data-day={d.day}
                data-free={free}
                disabled={!d.open && taken === 0}
                aria-pressed={on}
                aria-label={`${WEEKDAYS[clinicWeekday(clinicTime(d.day, "12:00"))]} ${toFa(j.jd)} ${JALALI_MONTHS[j.jm - 1]}: ${d.open ? `${toFa(free)} زمان آزاد، ${toFa(taken)} رزروشده` : "پزشک در این روز کار نمی‌کند"}`}
                onClick={() => setDay(d.day)}
                className={`flex min-h-16 flex-col items-center justify-between rounded-lg border px-0.5 py-1.5 transition-colors sm:min-h-[4.5rem] ${on ? "border-brand-600 bg-white shadow-[inset_0_0_0_1px_var(--color-brand-600)]" : d.open ? "border-line bg-white hover:border-line-strong" : "border-transparent bg-transparent text-faint"}`}
              >
                <span className={`text-base leading-none sm:text-lg ${on ? "font-semibold text-brand-700" : "font-medium"}`}>{toFa(j.jd)}</span>
                {d.open || taken ? (
                  <span className="flex w-full flex-col items-center gap-0.5 text-[0.6875rem] leading-[0.875rem] sm:text-xs">
                    <span className={free ? "text-ink" : "text-faint"}>{free ? `${toFa(free)} آزاد` : "پر"}</span>
                    {taken > 0 && <span className="text-faint">{toFa(taken)} رزرو</span>}
                    {/* the day at a glance: free and booked times as a bar */}
                    <span className="mt-0.5 flex h-1 w-4/5 overflow-hidden rounded-full bg-line">
                      <span className="bg-emerald-600" style={{ width: `${(free / Math.max(1, free + taken)) * 100}%` }} />
                    </span>
                  </span>
                ) : (
                  <span className="text-[0.6875rem] sm:text-xs">تعطیل</span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[0.8125rem] text-faint">ساعت‌ها به وقت تهران است. نوبت را تا {toFa(days.length)} روز آینده می‌توان رزرو کرد.</p>
      </div>

      {chosen && (
        <div className="fade" key={chosen.day}>
          <p className="text-sm font-medium">
            ساعت‌های {WEEKDAYS[clinicWeekday(clinicTime(chosen.day, "12:00"))]} ({toFa(SLOT_MINUTES)} دقیقه)
          </p>
          {chosen.slots.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{chosen.open ? "زمان‌های امروز گذشته است. روز دیگری را انتخاب کنید." : "پزشک در این روز کار نمی‌کند."}</p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
              {chosen.slots.map((s) =>
                s.state === "free" ? (
                  <button key={s.start} type="button" data-slot={s.time} aria-pressed={value === s.start} onClick={() => onChange(s.start)} className={`min-h-11 rounded-lg border px-2 py-2 text-sm font-medium tabular-nums transition-colors ${value === s.start ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong bg-white text-ink hover:border-ink"}`}>
                    {toFa(s.time)}
                  </button>
                ) : (
                  <div key={s.start} data-booked={s.time} className={`rounded-lg border px-2 py-1.5 text-center text-sm tabular-nums ${s.state === "current" ? "border-dashed border-amber-500 bg-white text-ink" : "border-transparent bg-raised text-faint"}`}>
                    <span className="block font-medium">{toFa(s.time)}</span>
                    <span className="block truncate text-xs">{s.state === "current" ? "نوبت فعلی" : s.patient ?? "رزروشده"}</span>
                  </div>
                ),
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
