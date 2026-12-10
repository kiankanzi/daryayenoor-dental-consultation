"use client";

import { useState } from "react";
import Link from "next/link";
import { Phone, Video } from "lucide-react";
import { ApiError, cancelAppointment, completeAppointment, displayName, type Appointment, type Case, type User } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

interface Props {
  appointments: Appointment[];
  patients: User[];
  cases: Case[];
  onChange: () => void;
}

/** The doctor's own appointments: open the patient's file, cancel, or record that the call took place. */
export default function AppointmentRows({ appointments, patients, cases, onChange }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const now = Date.now();

  async function cancel(a: Appointment) {
    if (!window.confirm("این نوبت لغو می‌شود و بیمار و مشاور آن را می‌بینند. ادامه می‌دهید؟")) return;
    await cancelAppointment(a.id);
    onChange();
  }
  async function complete(a: Appointment) {
    try {
      await completeAppointment(a.id, summary);
      setOpen(null);
      setSummary("");
      setError(null);
      onChange();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ثبت انجام نشد.");
    }
  }

  return (
    <ul className="divide-y divide-line">
      {appointments.map((a) => {
        const started = new Date(a.start).getTime() <= now;
        const cancelled = a.status === "cancelled";
        const done = a.status === "completed";
        const patient = patients.find((p) => p.id === a.patientId);
        const title = cases.find((c) => c.id === a.caseId)?.title;
        return (
          <li key={a.id} className={`rise py-4 ${cancelled ? "opacity-55" : ""}`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${done ? "bg-emerald-50 text-emerald-700" : cancelled ? "bg-line text-muted" : started ? "bg-note text-note-ink" : "bg-brand-50 text-brand-600"}`}>{a.type === "video" ? <Video size={20} /> : <Phone size={20} />}</span>
              <div className="min-w-0">
                <p className={`font-bold ${cancelled ? "line-through" : ""}`}>{formatDateTime(a.start)}</p>
                <p className="text-sm text-muted">
                  {patient ? (
                    <Link href={`/doctor/patient?id=${patient.id}`} className="font-semibold text-ink hover:text-brand-600">
                      {displayName(patient)}
                    </Link>
                  ) : (
                    "بیمار"
                  )}
                  ، {a.type === "video" ? "تماس تصویری" : "تماس صوتی"}
                  {title && <>، {title}</>}
                </p>
                {cancelled && <p className="text-xs text-muted">لغو شده توسط {a.cancelledBy}</p>}
                {done && <p className="text-xs font-semibold text-emerald-700">مشاوره انجام شد</p>}
                {a.status === "booked" && started && <p className="text-xs font-semibold text-note-ink">نتیجهٔ مشاوره ثبت نشده است</p>}
              </div>
              <div className="mr-auto flex flex-wrap items-center gap-1">
                {a.status === "booked" && started && (
                  <button
                    type="button"
                    className="btn btn-primary !px-4 !py-2 text-sm"
                    aria-expanded={open === a.id}
                    onClick={() => {
                      setOpen(open === a.id ? null : a.id);
                      setSummary("");
                      setError(null);
                    }}
                  >
                    ثبت نتیجهٔ مشاوره
                  </button>
                )}
                {a.status === "booked" && !started && (
                  <button type="button" onClick={() => cancel(a)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:bg-brand-50 hover:text-danger">
                    لغو نوبت
                  </button>
                )}
              </div>
            </div>
            {done && a.summary && <p className="mt-2 rounded-xl bg-canvas px-4 py-2.5 text-sm leading-7">{a.summary}</p>}
            {open === a.id && (
              <div className="fade mt-3 rounded-2xl border border-line bg-canvas p-4">
                <label className="block text-sm font-semibold">
                  خلاصهٔ مشاوره برای بیمار <span className="font-normal text-muted">(اختیاری)</span>
                  <textarea className="field mt-2 min-h-20" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="آنچه در تماس گفته شد و گام بعدی." />
                </label>
                {error && (
                  <p role="alert" className="mt-2 text-sm text-danger">
                    {error}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <button type="button" className="btn btn-primary !py-2.5 text-sm" onClick={() => complete(a)}>
                    مشاوره انجام شد
                  </button>
                  <button type="button" className="btn btn-quiet !py-2.5 text-sm" onClick={() => setOpen(null)}>
                    انصراف
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
