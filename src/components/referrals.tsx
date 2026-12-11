"use client";

import { useState } from "react";
import { ArrowLeft, Check, X } from "lucide-react";
import ToothChart, { type ChartView } from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { ApiError, createReferral, displayName, referralStatus, type Answer, type Case, type Referral, type ReferralStatus, type User } from "@/lib/api";
import { formatJalali, toFa } from "@/lib/format";
import type { ChartDentition } from "@/lib/teeth";
import { VIEWS, ageOf, defaultDentition, dentitionOptions } from "@/components/chart-options";
import type { ToothMark } from "@/lib/tooth-states";

// A referral asks a colleague to join a case. It is shown the same way to everyone;
// the buttons depend on who is looking.

const STATUS: Record<ReferralStatus, [string, string]> = {
  pending: ["در انتظار پاسخ", "bg-note text-note-ink"],
  active: ["پذیرفته شد", "bg-emerald-50 text-emerald-700"],
  declined: ["رد شد", "bg-line text-muted"],
  cancelled: ["پس گرفته شد", "bg-line text-muted"],
  closed: ["بررسی پایان یافت", "bg-line text-muted"],
};

const ANSWER: Record<Answer, string> = { pending: "در انتظار", accepted: "پذیرفت", declined: "نپذیرفت" };

function AnswerChip({ who, answer, by }: { who: string; answer: Answer; by?: string }) {
  const tone = answer === "accepted" ? "text-emerald-700" : answer === "declined" ? "text-danger" : "text-muted";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-xs">
      <span className="text-muted">{who}:</span>
      <span className={`font-semibold ${tone}`}>{ANSWER[answer]}</span>
      {by && answer !== "pending" && <span className="text-muted">(توسط {by})</span>}
    </span>
  );
}

interface ListProps {
  referrals: Referral[];
  doctors: User[];
  /** set for the patient's consultant: answers for the patient */
  onAnswerForPatient?: (r: Referral, accept: boolean) => void;
  /** set for the referring doctor: withdraws a waiting referral */
  onCancel?: (r: Referral) => void;
  /** the signed-in doctor, so only their own referrals can be withdrawn */
  viewerId?: string;
  /** set for those who may end an accepted referral: the two doctors and the patient's consultant */
  onClose?: (r: Referral) => void;
}

export function ReferralList({ referrals, doctors, onAnswerForPatient, onCancel, viewerId, onClose }: ListProps) {
  const name = (id: string) => displayName(doctors.find((d) => d.id === id));
  return (
    <ul className="space-y-3">
      {referrals.map((r) => {
        const status = referralStatus(r);
        const [label, style] = STATUS[status];
        const to = doctors.find((d) => d.id === r.toDoctorId);
        return (
          <li key={r.id} className="rise rounded-2xl border border-line bg-canvas p-4 text-sm">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold">{name(r.fromDoctorId)}</span>
              <ArrowLeft size={15} className="text-faint" aria-label="ارجاع به" />
              <span className="font-bold">{name(r.toDoctorId)}</span>
              {to?.specialty && <span className="text-muted">{to.specialty}</span>}
              <span className={`mr-auto rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{label}</span>
            </div>
            {r.teeth.length > 0 && <p className="mt-2 text-muted">دندان‌های مشخص‌شده: {r.teeth.map((t) => toFa(t)).join("، ")}</p>}
            {r.note && <p className="mt-1 leading-7">{r.note}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <AnswerChip who="همکار" answer={r.colleague} />
              <AnswerChip who="بیمار" answer={r.patient} by={r.patientAnsweredBy} />
              <span className="text-xs text-muted">{formatJalali(r.createdAt)}</span>
            </div>
            {status === "pending" && onAnswerForPatient && r.patient === "pending" && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <p className="w-full text-xs text-muted sm:w-auto">پس از هماهنگی با بیمار، از طرف او پاسخ دهید:</p>
                <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" onClick={() => onAnswerForPatient(r, true)}>
                  <Check size={16} />
                  پذیرش از طرف بیمار
                </button>
                <button type="button" className="btn btn-quiet !px-4 !py-2 text-sm" onClick={() => onAnswerForPatient(r, false)}>
                  <X size={16} />
                  رد
                </button>
              </div>
            )}
            {status === "pending" && onCancel && viewerId === r.fromDoctorId && (
              <div className="mt-3 border-t border-line pt-3">
                <button type="button" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:bg-brand-50 hover:text-danger" onClick={() => onCancel(r)}>
                  پس گرفتن ارجاع
                </button>
              </div>
            )}
            {status === "active" && onClose && (!viewerId || viewerId === r.fromDoctorId || viewerId === r.toDoctorId) && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3">
                <button type="button" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-brand-600 hover:bg-brand-50" onClick={() => onClose(r)}>
                  پایان بررسی همکار
                </button>
                <p className="text-xs text-muted">دندان‌های مشخص‌شدهٔ این ارجاع از نمودار برداشته می‌شود. همکار در تیم درمان می‌ماند.</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}


interface FormProps {
  c: Case;
  doctors: User[];
  marks: ToothMark[];
  patient: User;
  onDone: () => void;
  onCancel: () => void;
}

/** A doctor on the case asks a colleague to join it, pointing at the teeth in question. */
export function ReferralForm({ c, doctors, marks, patient, onDone, onCancel }: FormProps) {
  const others = doctors.filter((d) => !c.doctorIds.includes(d.id) && !d.disabledAt);
  const [to, setTo] = useState("");
  const [teeth, setTeeth] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [view, setView] = useState<ChartView>("occlusal");
  const [dentition, setDentition] = useState<ChartDentition>(defaultDentition(patient));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await createReferral({ caseId: c.id, toDoctorId: to, teeth, note });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ثبت ارجاع انجام نشد.");
      setBusy(false);
    }
  }

  if (others.length === 0) return <p className="text-sm text-muted">همهٔ پزشکان کلینیک هم‌اکنون در تیم درمان این پرونده هستند.</p>;

  return (
    <div className="fade space-y-5">
      <div>
        <p className="text-sm font-semibold">همکار</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {others.map((d) => (
            <button key={d.id} type="button" aria-pressed={d.id === to} onClick={() => setTo(d.id)} className={`rounded-xl border-[1.5px] bg-white px-4 py-2 text-right text-sm transition-colors ${d.id === to ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
              <span className="block font-bold">{displayName(d)}</span>
              <span className="block text-xs text-muted">{d.specialty}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold">دندان‌هایی که همکار باید ببیند</p>
          <div className="mr-auto flex flex-wrap gap-2">
            <Segmented label="نوع دندان‌ها" options={dentitionOptions(ageOf(patient))} value={dentition} onChange={setDentition} className="bg-white" />
            <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} className="bg-white" />
          </div>
        </div>
        <div className="mt-2 rounded-2xl border border-line bg-white p-3">
          <p className="mb-2 text-center text-sm text-muted">{teeth.length ? `دندان‌های انتخاب‌شده: ${[...teeth].sort((a, b) => a - b).map((t) => toFa(t)).join("، ")}` : "روی دندان‌ها بزنید تا مشخص شوند (اختیاری)."}</p>
          <ToothChart marks={marks} dentition={dentition} age={ageOf(patient)} view={view} picker={{ selected: teeth, onToggle: (fdi) => setTeeth((v) => (v.includes(fdi) ? v.filter((x) => x !== fdi) : [...v, fdi])) }} />
        </div>
      </div>

      <label className="block text-sm font-semibold">
        پرسش یا توضیح برای همکار
        <textarea className="field mt-2 min-h-24" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: آیا این دندان قابل نگهداری است یا باید کشیده شود؟" />
      </label>
      <p className="text-xs leading-6 text-muted">همکار شما پس از پذیرش خودش و پذیرش بیمار به پرونده اضافه می‌شود و به اطلاعات بیمار دسترسی پیدا می‌کند.</p>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" disabled={!to || busy} onClick={submit}>
          {busy ? "در حال ثبت…" : "ارسال ارجاع"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          انصراف
        </button>
      </div>
    </div>
  );
}
