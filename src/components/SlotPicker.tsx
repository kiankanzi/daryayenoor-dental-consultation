"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DayHours, Slot } from "@/lib/api";
import { BOOKING_DAYS_AHEAD, SLOT_MINUTES } from "@/lib/case-meta";
import { JALALI_MONTHS, WEEKDAYS, clinicWeekday, isoDay, jalaliParts, toFa } from "@/lib/format";

interface Props {
  /** the doctor's working hours: days outside them cannot be chosen */
  hours: DayHours[] | undefined;
  /** free slots of one day (yyyy-mm-dd on the clinic's clock) */
  load: (day: string) => Promise<Slot[]>;
  value: string | null;
  onChange: (start: string | null) => void;
}

/** Choose a day and then a free time on it. Used to book an appointment and to move one. */
export default function SlotPicker({ hours, load, value, onChange }: Props) {
  const days = useMemo(() => Array.from({ length: BOOKING_DAYS_AHEAD }, (_, i) => new Date(Date.now() + i * 86_400_000)), []);
  const [day, setDay] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | "failed" | null>(null);
  const loader = useRef(load);
  loader.current = load;
  const change = useRef(onChange);
  change.current = onChange;

  useEffect(() => {
    if (!day) return;
    let alive = true;
    setSlots(null);
    change.current(null);
    loader
      .current(day)
      .then((s) => alive && setSlots(s))
      .catch(() => alive && setSlots("failed"));
    return () => {
      alive = false;
    };
  }, [day]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold">روز</p>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-2">
          {days.map((d) => {
            const id = isoDay(d);
            const j = jalaliParts(d);
            const open = !!hours?.some((h) => h.day === clinicWeekday(d));
            return (
              <button key={id} type="button" data-day={id} disabled={!open} aria-pressed={day === id} onClick={() => setDay(id)} className={`w-[4.5rem] shrink-0 rounded-2xl border-[1.5px] py-2.5 text-center transition-colors ${day === id ? "border-brand-600 bg-brand-600 text-white" : open ? "border-line bg-white hover:border-brand-300" : "border-line bg-canvas text-faint"}`}>
                <span className="block text-xs">{WEEKDAYS[clinicWeekday(d)]}</span>
                <span className="block text-xl font-extrabold">{toFa(j.jd)}</span>
                <span className="block text-xs">{JALALI_MONTHS[j.jm - 1]}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted">روزهای کم‌رنگ خارج از ساعات کاری این پزشک است. ساعت‌ها به وقت تهران است.</p>
      </div>

      {day && (
        <div>
          <p className="text-sm font-semibold">ساعت ({toFa(SLOT_MINUTES)} دقیقه)</p>
          {slots === null ? (
            <p className="mt-2 text-sm text-muted">در حال بارگذاری…</p>
          ) : slots === "failed" ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              زمان‌های خالی این روز بارگذاری نشد. روز را دوباره انتخاب کنید.
            </p>
          ) : slots.length === 0 ? (
            <p className="mt-2 text-sm text-muted">در این روز زمان خالی وجود ندارد. روز دیگری را انتخاب کنید.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {slots.map((s) => (
                <button key={s.start} type="button" data-slot={s.time} aria-pressed={value === s.start} onClick={() => onChange(s.start)} className={`rounded-xl border-[1.5px] px-4 py-2 text-sm font-bold tabular-nums transition-colors ${value === s.start ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white hover:border-brand-300"}`}>
                  {toFa(s.time)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
