"use client";

import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import Segmented from "@/components/Segmented";
import BookingCalendar from "@/components/BookingCalendar";
import { ApiError, bookAppointment, displayName, getClinicInfo, getDoctorCalendar, type Case, type User } from "@/lib/api";
import { CALL_TYPES, type CallType } from "@/lib/case-meta";
import { formatToman } from "@/lib/format";
import Spinner from "@/components/Spinner";

/** Book a call for a case from the free hours of one of its doctors. */
export default function BookingForm({ c, doctors, onBooked, onCancel }: { c: Case; doctors: User[]; onBooked: () => void; onCancel: () => void }) {
  const team = doctors.filter((d) => c.doctorIds.includes(d.id) && !d.disabledAt);
  const [doctorId, setDoctorId] = useState(c.leadDoctorId ?? team[0]?.id ?? "");
  const doctor = team.find((d) => d.id === doctorId);
  const [slot, setSlot] = useState<string | null>(null);
  // a phone call (the doctor rings the patient's number) unless the admin has turned video calls on
  const [type, setType] = useState<CallType>("voice");
  const [video, setVideo] = useState(false);
  useEffect(() => {
    getClinicInfo().then((c) => setVideo(!!c.videoCalls), () => {});
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      await bookAppointment({ caseId: c.id, doctorId, start: slot, type: video ? type : "voice" });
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
        <p className="text-sm font-medium">پزشک</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {team.map((d) => (
            <button key={d.id} type="button" aria-pressed={d.id === doctorId} onClick={() => {
              setDoctorId(d.id);
              setSlot(null);
            }} className="option px-4 py-2 text-start text-sm">
              <span className="block font-medium">{displayName(d)}</span>
              <span className="block text-[0.8125rem] text-faint">{d.specialty}</span>
            </button>
          ))}
        </div>
      </div>

      <BookingCalendar key={doctorId} load={() => getDoctorCalendar(doctorId)} value={slot} onChange={setSlot} />

      <div className="flex flex-wrap items-center gap-4">
        {video ? (
          <Segmented label="نوع تماس" options={CALL_TYPES} value={type} onChange={setType} />
        ) : (
          <p className="inline-flex items-center gap-2 text-sm text-muted" data-voice-only>
            <Phone size={16} className="text-faint" />
            نوع تماس: <span className="font-medium text-ink">تماس تلفنی</span>، پزشک با شمارهٔ موبایل بیمار تماس می‌گیرد
          </p>
        )}
        {doctor && <p className="text-sm text-muted">هزینهٔ مشاوره: <span className="font-semibold text-ink">{formatToman(doctor.fee ?? 0)}</span></p>}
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
