"use client";

import { useState } from "react";
import Segmented from "@/components/Segmented";
import BookingCalendar from "@/components/BookingCalendar";
import { ApiError, bookAppointment, displayName, getDoctorCalendar, type Case, type User } from "@/lib/api";
import { CALL_TYPES, type CallType } from "@/lib/case-meta";
import { formatToman } from "@/lib/format";
import Spinner from "@/components/Spinner";

/** Book a call for a case from the free hours of one of its doctors. */
export default function BookingForm({ c, doctors, onBooked, onCancel }: { c: Case; doctors: User[]; onBooked: () => void; onCancel: () => void }) {
  const team = doctors.filter((d) => c.doctorIds.includes(d.id) && !d.disabledAt);
  const [doctorId, setDoctorId] = useState(c.leadDoctorId ?? team[0]?.id ?? "");
  const doctor = team.find((d) => d.id === doctorId);
  const [slot, setSlot] = useState<string | null>(null);
  const [type, setType] = useState<CallType>("video");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  if (team.length === 0) return <p className="text-sm text-muted">برای رزرو نوبت، ابتدا دست‌کم یک پزشک به مشاوره اضافه کنید.</p>;

  return (
    <div className="fade space-y-5">
      <div>
        <p className="text-sm font-semibold">پزشک</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {team.map((d) => (
            <button key={d.id} type="button" aria-pressed={d.id === doctorId} onClick={() => {
              setDoctorId(d.id);
              setSlot(null);
            }} className={`rounded-xl border-[1.5px] px-4 py-2 text-right text-sm transition-colors ${d.id === doctorId ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
              <span className="block font-bold">{displayName(d)}</span>
              <span className="block text-xs text-muted">{d.specialty}</span>
            </button>
          ))}
        </div>
      </div>

      <BookingCalendar key={doctorId} load={() => getDoctorCalendar(doctorId)} value={slot} onChange={setSlot} />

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
          {busy && <Spinner />}{busy ? "در حال رزرو…" : "رزرو نوبت"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          انصراف
        </button>
      </div>
    </div>
  );
}
