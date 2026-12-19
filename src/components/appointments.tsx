"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Phone, Video } from "lucide-react";
import BookingCalendar from "@/components/BookingCalendar";
import { useSession } from "@/components/SessionProvider";
import { attempt, errorText } from "@/components/Toast";
import { PHONE_CALL_NOTE, appointmentPhase, phaseLabel, cancelAppointment, completeAppointment, displayName, getRescheduleCalendar, rescheduleAppointment, type Appointment, type AppointmentPhase, type Case, type User } from "@/lib/api";
import { CALL_OPENS_MINUTES_BEFORE, LATE_WINDOW_MINUTES } from "@/lib/case-meta";
import { formatDateTime, formatMobile, formatToman, toFa } from "@/lib/format";
import Spinner from "@/components/Spinner";

/** The current time, refreshed every few seconds, so that what depends on the clock does not go stale on an open page. */
export function useNow(seconds = 20): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), seconds * 1000);
    return () => window.clearInterval(t);
  }, [seconds]);
  return now;
}

// the dot in a status label: plum ahead, green open or done, amber waiting for its result, grey otherwise
const PHASE_DOT: Record<AppointmentPhase, string> = {
  upcoming: "bg-brand-500",
  open: "bg-emerald-600",
  held: "bg-amber-500",
  missed: "bg-faint/50",
  completed: "bg-emerald-600",
  cancelled: "bg-faint/50",
};

interface Props {
  appointments: Appointment[];
  /** to name the doctor of each appointment and to know their working days */
  doctors?: User[];
  /** to name the patient of each appointment */
  patients?: User[];
  /** the patient's mobile number, for a list inside one patient's file: the doctor rings it for a phone call */
  mobile?: string;
  cases?: Case[];
  /** where a patient's name leads: the patient's file in the viewer's area */
  patientHref?: (patientId: string) => string;
  /** called after anything changed; leave it out for a list that is only read */
  onChange?: () => void;
}

type Panel = { id: string; kind: "move" | "result" } | null;

/**
 * Appointments as each person sees them. The patient and the doctor of a video call can enter its
 * call room; a phone call has none, and its doctor rings the patient's number. The two of them and the
 * patient's consultant can move or cancel it until it starts; the doctor records the outcome afterwards.
 */
export function AppointmentList({ appointments, doctors, patients, mobile, cases, patientHref, onChange }: Props) {
  const { user } = useSession();
  const now = useNow();
  const [panel, setPanel] = useState<Panel>(null);
  if (!user) return null;

  const toggle = (id: string, kind: "move" | "result") => setPanel(panel?.id === id && panel.kind === kind ? null : { id, kind });
  const done = () => {
    setPanel(null);
    onChange?.();
  };

  async function cancel(a: Appointment) {
    if (!window.confirm("این نوبت لغو می‌شود و بیمار، پزشک و اکانت منیجر از آن باخبر می‌شوند. ادامه می‌دهید؟")) return;
    await attempt(() => cancelAppointment(a.id), onChange);
  }

  return (
    <ul className="divide-y divide-line">
      {appointments.map((a) => {
        const phase = appointmentPhase(a, now);
        const patient = patients?.find((p) => p.id === a.patientId);
        const doctor = doctors?.find((d) => d.id === a.doctorId) ?? (user.id === a.doctorId ? user : undefined);
        const title = cases?.find((c) => c.id === a.caseId)?.title;
        const inCall = user.id === a.patientId || user.id === a.doctorId;
        const mine = !!onChange && (inCall || user.role === "consultant" || user.role === "admin");
        const beforeStart = a.status === "booked" && new Date(a.start).getTime() > now;
        const canRecord = !!onChange && user.id === a.doctorId && (phase === "held" || phase === "missed" || (phase === "open" && !beforeStart));
        const video = a.type === "video";
        // a phone call: the doctor rings the patient's own number
        const ring = !video && user.id === a.doctorId && (phase === "upcoming" || phase === "open") ? (patient?.mobile ?? mobile) : undefined;
        return (
          <li key={a.id} data-phase={phase} className={`rise py-4 ${phase === "cancelled" ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="shrink-0 self-start pt-1 text-faint">{video ? <Video size={19} /> : <Phone size={19} />}</span>
              <div className="min-w-0 flex-1 basis-56">
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className={`font-medium ${phase === "cancelled" ? "line-through" : ""}`}>{formatDateTime(a.start)}</span>
                  <span className="tag">
                    <span className={`h-1.5 w-1.5 rounded-full ${PHASE_DOT[phase]}`} aria-hidden="true" />
                    {phaseLabel(a, phase)}
                  </span>
                </p>
                <p className="text-[0.9375rem] text-muted">
                  {patient &&
                    (patientHref ? (
                      <Link href={patientHref(patient.id)} className="font-medium text-ink underline-offset-4 hover:underline">
                        {displayName(patient)}
                      </Link>
                    ) : (
                      <span className="font-medium text-ink">{displayName(patient)}</span>
                    ))}
                  {patient && user.id !== a.doctorId && "، "}
                  {user.id !== a.doctorId && displayName(doctor)}
                  {(patient || user.id !== a.doctorId) && "، "}
                  {video ? "تماس تصویری" : "تماس تلفنی"}
                  {title && <>، {title}</>}
                </p>
                <p className="text-[0.8125rem] text-faint">
                  هزینهٔ مشاوره: {formatToman(a.fee)}
                  {phase === "cancelled" && <>، لغو توسط {a.cancelledBy}</>}
                  {a.rescheduledBy && a.status === "booked" && <>، زمان آن را {a.rescheduledBy} تغییر داده است</>}
                </p>
                {phase === "missed" && <p className="mt-1 text-sm leading-6 text-muted">تا {toFa(LATE_WINDOW_MINUTES)} دقیقه پس از زمان نوبت، هر دو طرف وارد اتاق تماس نشدند. برای نوبت تازه با اکانت منیجر هماهنگ کنید.</p>}
                {phase === "upcoming" && inCall && video && <p className="mt-1 text-sm leading-6 text-faint">اتاق تماس {toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از زمان نوبت باز می‌شود.</p>}
                {(phase === "upcoming" || phase === "open") && !video && user.id === a.patientId && <p className="mt-1 text-sm leading-6 text-faint" data-phone-call>{PHONE_CALL_NOTE}</p>}
                {(phase === "upcoming" || phase === "open") && !video && user.id === a.doctorId && <p className="mt-1 text-sm leading-6 text-faint" data-phone-call>در زمان نوبت با شمارهٔ موبایل بیمار تماس بگیرید.</p>}
              </div>
              <div className="flex flex-wrap items-center gap-1 sm:ms-auto">
                {inCall && video && phase === "open" && (
                  <Link href={`/call?id=${a.id}`} className="btn btn-primary !min-h-10 !px-4 text-sm">
                    <Video size={16} />
                    ورود به اتاق تماس
                  </Link>
                )}
                {inCall && video && phase === "upcoming" && (
                  <Link href={`/call?id=${a.id}&demo=1`} className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-raised hover:text-ink" title="پیش از زمان نوبت، دوربین و میکروفون خود را امتحان کنید">
                    دیدن اتاق تماس
                  </Link>
                )}
                {ring && (
                  <a href={`tel:${ring}`} dir="ltr" className={phase === "open" ? "btn btn-primary nums !min-h-10 !px-4 text-sm" : "nums rounded-lg px-3 py-1.5 text-sm font-medium text-ink hover:bg-raised"} aria-label={`تماس با بیمار به شمارهٔ ${formatMobile(ring)}`}>
                    <Phone size={16} />
                    {formatMobile(ring)}
                  </a>
                )}
                {canRecord && (
                  <button type="button" className={phase === "held" ? "btn btn-primary !min-h-10 !px-4 text-sm" : "rounded-lg px-3 py-1.5 text-sm font-medium text-ink hover:bg-raised"} aria-expanded={panel?.id === a.id && panel.kind === "result"} onClick={() => toggle(a.id, "result")}>
                    ثبت نتیجهٔ مشاوره
                  </button>
                )}
                {mine && beforeStart && (
                  <>
                    <button type="button" className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-raised hover:text-ink" aria-expanded={panel?.id === a.id && panel.kind === "move"} onClick={() => toggle(a.id, "move")}>
                      تغییر زمان
                    </button>
                    <button type="button" onClick={() => cancel(a)} className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-raised hover:text-danger">
                      لغو نوبت
                    </button>
                  </>
                )}
              </div>
            </div>
            {phase === "completed" && a.summary && <p className="mt-2 border-s-2 border-line-strong ps-4 text-[0.9375rem] leading-7">{a.summary}</p>}
            {panel?.id === a.id && panel.kind === "move" && <MoveForm a={a} doctor={doctor} onDone={done} onCancel={() => setPanel(null)} />}
            {panel?.id === a.id && panel.kind === "result" && <ResultForm a={a} onDone={done} onCancel={() => setPanel(null)} />}
          </li>
        );
      })}
    </ul>
  );
}

function MoveForm({ a, doctor, onDone, onCancel }: { a: Appointment; doctor: User | undefined; onDone: () => void; onCancel: () => void }) {
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      await rescheduleAppointment(a.id, slot);
      onDone();
    } catch (e) {
      setError(errorText(e, "تغییر زمان انجام نشد. دوباره تلاش کنید."));
      setBusy(false);
    }
  }
  return (
    <div className="fade mt-3 space-y-4 rounded-2xl border border-line bg-canvas p-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <CalendarClock size={17} className="text-faint" />
        زمان تازه برای نوبت {formatDateTime(a.start)}
      </p>
      <BookingCalendar load={() => getRescheduleCalendar(a.id)} value={slot} onChange={setSlot} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary !py-2.5 text-sm" disabled={!slot || busy} onClick={submit}>
          {busy && <Spinner />}{busy ? "در حال ثبت…" : "انتقال نوبت"}
        </button>
        <button type="button" className="btn btn-quiet !py-2.5 text-sm" onClick={onCancel}>
          انصراف
        </button>
      </div>
    </div>
  );
}

function ResultForm({ a, onDone, onCancel }: { a: Appointment; onDone: () => void; onCancel: () => void }) {
  const [summary, setSummary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      await completeAppointment(a.id, summary);
      onDone();
    } catch (e) {
      setError(errorText(e, "ثبت انجام نشد."));
      setBusy(false);
    }
  }
  return (
    <div className="fade mt-3 rounded-2xl border border-line bg-canvas p-4">
      <label className="block text-sm font-medium">
        خلاصهٔ مشاوره برای بیمار <span className="font-normal text-muted">(اختیاری)</span>
        <textarea autoFocus className="field mt-2 min-h-20" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="آنچه در تماس گفته شد و گام بعدی." />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-primary !py-2.5 text-sm" disabled={busy} onClick={submit}>
          مشاوره انجام شد
        </button>
        <button type="button" className="btn btn-quiet !py-2.5 text-sm" onClick={onCancel}>
          انصراف
        </button>
      </div>
    </div>
  );
}
