"use client";

import { useState } from "react";
import { Check, Heart } from "lucide-react";
import BookingForm from "@/components/consultant/BookingForm";
import ProblemsEditor, { Chip, emptyProblem, isBlank } from "@/components/consultant/ProblemsEditor";
import { ApiError, createCase, displayName, type Case, type ProblemInput, type User } from "@/lib/api";
import { GOAL_SUGGESTIONS } from "@/lib/case-meta";
import { formatToman, toFa } from "@/lib/format";
import Spinner from "@/components/Spinner";

const STEPS = ["مشکلات بیمار", "انتظار بیمار", "پزشک مشاوره", "رزرو نوبت"];

/**
 * Opens a case on the patient's behalf, as a form: the problems, what the patient hopes for, the one
 * doctor who takes the case, and the first call. Consulting doctors are added once the case exists.
 */
export default function CaseWizard({ patient, doctors, onDone, onCancel }: { patient: User; doctors: User[]; onDone: () => void; onCancel: () => void }) {
  const patientId = patient.id;
  const active = doctors.filter((d) => !d.disabledAt);
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [problems, setProblems] = useState<ProblemInput[]>([emptyProblem()]);
  const [fullCheckup, setFullCheckup] = useState(false);
  const [goal, setGoal] = useState("");
  // starts on the doctor the patient asked for when signing up; the account manager may choose another
  const [doctorId, setDoctorId] = useState(() => (active.some((d) => d.id === patient.preferredDoctorId) ? patient.preferredDoctorId! : ""));
  const [created, setCreated] = useState<Case | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const c = await createCase(patientId, { title, problems: problems.filter((p) => !isBlank(p)), goal: { fullCheckup, text: fullCheckup ? "" : goal }, doctorId });
      setCreated(c);
      setStep(3);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ایجاد مشاوره انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fade" data-case-wizard>
      <ol className="mb-7 grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined}>
            <span className={`block h-1.5 rounded-full transition-colors duration-500 ${i <= step ? "bg-brand-600" : "bg-line"}`} />
            <span className={`mt-2 flex items-center gap-1.5 text-xs sm:text-sm ${i === step ? "font-bold text-ink" : "text-muted"}`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${i < step ? "bg-brand-600 text-white" : i === step ? "bg-brand-100 text-brand-700" : "bg-line text-muted"}`}>{i < step ? <Check size={12} strokeWidth={3} /> : toFa(i + 1)}</span>
              {label}
            </span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div key="s0" className="rise space-y-6">
          <p className="text-muted">هر مشکل بیمار را جداگانه بنویسید. محل هر مشکل را با انتخاب ناحیه یا دندان مشخص کنید؛ پس از ایجاد مشاوره روی نمودار دندان بیمار نمایش داده می‌شود.</p>
          <ProblemsEditor problems={problems} onChange={setProblems} person={patient} />
          <div>
            <label htmlFor="case-title" className="block text-sm font-semibold">
              عنوان مشاوره <span className="font-normal text-muted">(اختیاری)</span>
            </label>
            <input id="case-title" className="field mt-2" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="اگر خالی بماند، از نوع مشکل ساخته می‌شود" />
          </div>
        </div>
      )}

      {step === 1 && (
        <div key="s1" className="rise space-y-5">
          <p className="text-muted">بیمار چه نتیجه‌ای می‌خواهد؟ این بخش اختیاری است.</p>
          <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] p-4 transition-colors ${fullCheckup ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
            <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={fullCheckup} onChange={(e) => setFullCheckup(e.target.checked)} />
            <span>
              <span className="block font-bold">معاینهٔ کامل</span>
              <span className="block text-sm text-muted">بیمار درخواست مشخصی ندارد و بررسی کامل می‌خواهد.</span>
            </span>
          </label>
          {!fullCheckup && (
            <div className="fade">
              <label htmlFor="case-goal" className="block text-sm font-semibold">
                درخواست بیمار
              </label>
              <textarea id="case-goal" className="field mt-2 min-h-24" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="مثلاً: برای دندان کشیده‌شده ایمپلنت می‌خواهد." />
              <div className="mt-3 flex flex-wrap gap-2">
                {GOAL_SUGGESTIONS.map((g) => (
                  <Chip key={g} on={goal.includes(g)} onClick={() => setGoal((v) => (v.includes(g) ? v : v ? `${v}، ${g}` : g))}>
                    {g}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div key="s2" className="rise space-y-4">
          <p className="text-muted">پزشک این مشاوره را انتخاب کنید. هر مشاوره با یک پزشک ثبت می‌شود؛ پزشک مشاور را پس از ایجاد مشاوره می‌توان اضافه کرد.</p>
          <div role="radiogroup" aria-label="پزشک مشاوره" className="grid gap-2 sm:grid-cols-2">
            {active.map((d) => {
              const on = doctorId === d.id;
              return (
                <button key={d.id} type="button" role="radio" aria-checked={on} onClick={() => setDoctorId(d.id)} className={`flex items-center gap-3 rounded-2xl border-[1.5px] p-3.5 text-right transition-colors ${on ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px] transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-transparent"}`}>
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold">{displayName(d)}</span>
                    <span className="block truncate text-sm text-muted">{d.specialty}</span>
                    <span className="block text-xs text-muted">هزینهٔ مشاوره: {formatToman(d.fee ?? 0)}</span>
                    {d.id === patient.preferredDoctorId && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                        <Heart size={11} className="fill-rose-600 text-rose-600" />
                        ترجیح بیمار
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 3 && created && (
        <div key="s3" className="rise space-y-4">
          <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">مشاورهٔ «{created.title}» ایجاد شد و مشکلات بیمار روی نمودار دندان او ثبت شد. اکنون می‌توانید نوبت مشاوره را رزرو کنید.</p>
          <BookingForm c={created} doctors={doctors} onBooked={onDone} onCancel={onDone} />
        </div>
      )}

      {error && (
        <p role="alert" className="mt-5 text-sm text-danger">
          {error}
        </p>
      )}

      {step < 3 && (
        <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-5">
          {step < 2 ? (
            <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)}>
              ادامه
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={busy || !doctorId} onClick={create}>
              {busy && <Spinner />}{busy ? "در حال ایجاد…" : "ایجاد مشاوره و رزرو نوبت"}
            </button>
          )}
          {step > 0 && (
            <button type="button" className="btn btn-quiet" onClick={() => setStep(step - 1)}>
              مرحلهٔ قبل
            </button>
          )}
          <button type="button" className="btn btn-quiet mr-auto text-muted" onClick={onCancel}>
            انصراف
          </button>
        </div>
      )}
    </div>
  );
}
