"use client";

import { useState } from "react";
import { Check, Heart } from "lucide-react";
import BookingForm from "@/components/consultant/BookingForm";
import ProblemsEditor, { Chip, emptyProblem, isBlank } from "@/components/consultant/ProblemsEditor";
import { ApiError, createCase, displayName, wantedSpecialty, type Case, type ProblemInput, type User } from "@/lib/api";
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
  // the patient chose a specialty, not a doctor: doctors of that specialty come first
  const wanted = wantedSpecialty(patient, doctors);
  const fits = (d: User) => !!wanted && d.specialty?.trim() === wanted;
  const active = doctors.filter((d) => !d.disabledAt).sort((a, b) => Number(fits(b)) - Number(fits(a)));
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [problems, setProblems] = useState<ProblemInput[]>([emptyProblem()]);
  const [fullCheckup, setFullCheckup] = useState(false);
  const [goal, setGoal] = useState("");
  // starts on the only doctor of the wanted specialty, if there is just one; the account manager may choose another
  const [doctorId, setDoctorId] = useState(() => {
    const matching = active.filter(fits);
    return matching.length === 1 ? matching[0].id : "";
  });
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
            <span className={`block h-1 rounded-full transition-colors duration-200 ${i <= step ? "bg-brand-600" : "bg-line"}`} />
            <span className={`mt-2 flex items-center gap-1.5 text-[0.8125rem] sm:text-sm ${i === step ? "font-medium text-ink" : "text-faint"}`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs ${i < step ? "bg-brand-600 text-white" : i === step ? "text-brand-700 ring-[1.5px] ring-brand-600" : "ring-1 ring-line-strong"}`}>{i < step ? <Check size={12} strokeWidth={3} /> : toFa(i + 1)}</span>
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
            <label htmlFor="case-title" className="block text-sm font-medium">
              عنوان مشاوره <span className="font-normal text-muted">(اختیاری)</span>
            </label>
            <input id="case-title" className="field mt-2" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="اگر خالی بماند، از نوع مشکل ساخته می‌شود" />
          </div>
        </div>
      )}

      {step === 1 && (
        <div key="s1" className="rise space-y-5">
          <p className="text-muted">بیمار چه نتیجه‌ای می‌خواهد؟ این بخش اختیاری است.</p>
          <label className={`option flex cursor-pointer items-center gap-3 p-4 ${fullCheckup ? "is-on" : ""}`}>
            <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={fullCheckup} onChange={(e) => setFullCheckup(e.target.checked)} />
            <span>
              <span className="block font-medium">معاینهٔ کامل</span>
              <span className="block text-sm text-muted">بیمار درخواست مشخصی ندارد و بررسی کامل می‌خواهد.</span>
            </span>
          </label>
          {!fullCheckup && (
            <div className="fade">
              <label htmlFor="case-goal" className="block text-sm font-medium">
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
                <button key={d.id} type="button" role="radio" aria-checked={on} onClick={() => setDoctorId(d.id)} className="option flex items-center gap-3 p-3.5 text-start">
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong bg-white text-transparent"}`}>
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">{displayName(d)}</span>
                    <span className="block truncate text-sm text-muted">{d.specialty}</span>
                    <span className="block text-[0.8125rem] text-faint">هزینهٔ مشاوره: {formatToman(d.fee ?? 0)}</span>
                    {fits(d) && (
                      <span className="tag mt-1.5">
                        <Heart size={12} className="text-muted" />
                        تخصص دلخواه بیمار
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
          <p className="flex items-start gap-2 text-sm leading-7">
            <Check size={18} className="mt-1 shrink-0 text-emerald-600" />
            <span>مشاورهٔ «{created.title}» ایجاد شد و مشکلات بیمار روی نمودار دندان او ثبت شد. اکنون می‌توانید نوبت مشاوره را رزرو کنید.</span>
          </p>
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
          <button type="button" className="btn btn-quiet ms-auto text-muted" onClick={onCancel}>
            انصراف
          </button>
        </div>
      )}
    </div>
  );
}
