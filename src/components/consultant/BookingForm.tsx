"use client";

import { useEffect, useMemo, useState } from "react";
import Segmented from "@/components/Segmented";
import { ApiError, bookAppointment, displayName, getAvailableSlots, type Case, type Slot, type User } from "@/lib/api";
import { CALL_TYPES, SLOT_MINUTES, type CallType } from "@/lib/case-meta";
import { JALALI_MONTHS, WEEKDAYS, formatToman, isoDay, jalaliParts, toFa } from "@/lib/format";

const DAYS_AHEAD = 14;

/** Book a call for a case from the free hours of one of its doctors. */
export default function BookingForm({ c, doctors, onBooked, onCancel }: { c: Case; doctors: User[]; onBooked: () => void; onCancel: () => void }) {
  const team = doctors.filter((d) => c.doctorIds.includes(d.id) && !d.disabledAt);
  const [doctorId, setDoctorId] = useState(c.leadDoctorId ?? team[0]?.id ?? "");
  const doctor = team.find((d) => d.id === doctorId);
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(Date.now() + i * 86_400_000)), []);
  const works = (d: Date) => !!doctor?.hours?.some((h) => h.day === d.getDay());
  const [day, setDay] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [type, setType] = useState<CallType>("video");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // a different doctor has different working days
  useEffect(() => {
    setDay(null);
    setSlot(null);
    setSlots(null);
  }, [doctorId]);

  useEffect(() => {
    if (!day || !doctorId) return;
    let alive = true;
    setSlots(null);
    setSlot(null);
    getAvailableSlots(doctorId, day).then((s) => alive && setSlots(s));
    return () => {
      alive = false;
    };
  }, [day, doctorId]);

  async function submit() {
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      await bookAppointment({ caseId: c.id, doctorId, start: slot, type });
      onBooked();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "رزرو انجام نشد. دوباره تلاش کنید.");
      setBusy(false);
    }
  }

  if (team.length === 0) return <p className="text-sm text-muted">برای رزرو نوبت، ابتدا دست‌کم یک پزشک به پرونده اضافه کنید.</p>;

  return (
    <div className="fade space-y-5">
      <div>
        <p className="text-sm font-semibold">پزشک</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {team.map((d) => (
            <button key={d.id} type="button" aria-pressed={d.id === doctorId} onClick={() => setDoctorId(d.id)} className={`rounded-xl border-[1.5px] px-4 py-2 text-right text-sm transition-colors ${d.id === doctorId ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
              <span className="block font-bold">{displayName(d)}</span>
              <span className="block text-xs text-muted">{d.specialty}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold">روز</p>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-2">
          {days.map((d) => {
            const id = isoDay(d);
            const j = jalaliParts(d);
            const open = works(d);
            return (
              <button key={id} type="button" disabled={!open} aria-pressed={day === id} onClick={() => setDay(id)} className={`w-[4.5rem] shrink-0 rounded-2xl border-[1.5px] py-2.5 text-center transition-colors ${day === id ? "border-brand-600 bg-brand-600 text-white" : open ? "border-line hover:border-brand-300" : "border-line bg-canvas text-faint"}`}>
                <span className="block text-xs">{WEEKDAYS[d.getDay()]}</span>
                <span className="block text-xl font-extrabold">{toFa(j.jd)}</span>
                <span className="block text-xs">{JALALI_MONTHS[j.jm - 1]}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted">روزهای کم‌رنگ خارج از ساعات کاری این پزشک است.</p>
      </div>

      {day && (
        <div>
          <p className="text-sm font-semibold">ساعت ({toFa(SLOT_MINUTES)} دقیقه)</p>
          {slots === null ? (
            <p className="mt-2 text-sm text-muted">در حال بارگذاری…</p>
          ) : slots.length === 0 ? (
            <p className="mt-2 text-sm text-muted">در این روز زمان خالی وجود ندارد. روز دیگری را انتخاب کنید.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {slots.map((s) => (
                <button key={s.start} type="button" aria-pressed={slot === s.start} onClick={() => setSlot(s.start)} className={`rounded-xl border-[1.5px] px-4 py-2 text-sm font-bold tabular-nums transition-colors ${slot === s.start ? "border-brand-600 bg-brand-600 text-white" : "border-line hover:border-brand-300"}`}>
                  {toFa(s.time)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <Segmented label="نوع تماس" options={CALL_TYPES} value={type} onChange={setType} />
        {doctor && <p className="text-sm text-muted">هزینهٔ مشاوره: <span className="font-bold text-ink">{formatToman(doctor.fee ?? 0)}</span></p>}
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" disabled={!slot || busy} onClick={submit}>
          {busy ? "در حال رزرو…" : "رزرو نوبت"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          انصراف
        </button>
      </div>
    </div>
  );
}
