"use client";

import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { ApiError, MAX_SURVEY_COMMENT, answerSurvey, type SurveyView } from "@/lib/api";
import { toFa } from "@/lib/format";
import Spinner from "@/components/Spinner";

// The survey a patient answers once a consultation is over, and the stars it is read with.

const WORDS = ["", "خیلی بد", "بد", "معمولی", "خوب", "عالی"];

/** One to five stars as a group of choices: arrow keys move between them, as with any radio group. */
export function StarChoice({ name, legend, hint, value, onChange }: { name: string; legend: string; hint?: string; value: number; onChange: (n: number) => void }) {
  return (
    <fieldset className="rounded-2xl border border-line p-4 sm:p-5" data-stars={name}>
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap items-baseline gap-x-2" aria-hidden="true">
        <span className="font-bold">{legend}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </div>
      {/* the first star on the right, as Persian is read */}
      <div className="mt-3 flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="star-choice grid h-11 w-11 cursor-pointer place-items-center rounded-xl">
            <input type="radio" className="peer sr-only" name={name} value={n} checked={value === n} onChange={() => onChange(n)} aria-label={`${toFa(n)} از ۵، ${WORDS[n]}`} />
            <Star size={28} strokeWidth={1.6} className={n <= value ? "fill-gold-400 text-gold-500" : "text-line-strong"} aria-hidden="true" />
          </label>
        ))}
        <span className="mr-2 min-w-16 text-sm font-semibold text-muted" aria-live="polite">
          {value ? WORDS[value] : ""}
        </span>
      </div>
    </fieldset>
  );
}

/** Stars shown, not chosen: for an answer already given. */
export function Stars({ value, size = 16, label }: { value: number; size?: number; label?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${label ? label + ": " : ""}${toFa(value)} از ۵`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} strokeWidth={1.6} aria-hidden="true" className={n <= Math.round(value) ? "fill-gold-400 text-gold-500" : "text-line-strong"} />
      ))}
    </span>
  );
}

export function SurveyForm({ survey, onDone }: { survey: SurveyView; onDone: (s: SurveyView) => void }) {
  const [overall, setOverall] = useState(0);
  const [doctor, setDoctor] = useState(0);
  const [consultant, setConsultant] = useState(0);
  const [recommend, setRecommend] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!overall || (survey.doctorId && !doctor) || (survey.consultantId && !consultant)) return setError("به هر پرسش از یک تا پنج ستاره بدهید.");
    if (recommend === null) return setError("بگویید ما را به دیگران پیشنهاد می‌کنید یا نه.");
    setBusy(true);
    setError(null);
    try {
      onDone(await answerSurvey(survey.id, { overall, doctor: doctor || undefined, consultant: consultant || undefined, recommend, comment }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "پاسخ شما ثبت نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-survey-form>
      <StarChoice name="overall" legend="تجربهٔ کلی شما" value={overall} onChange={setOverall} />
      {survey.doctorId && <StarChoice name="doctor" legend="پزشک" hint={survey.doctorName} value={doctor} onChange={setDoctor} />}
      {survey.consultantId && <StarChoice name="consultant" legend="اکانت منیجر" hint={survey.consultantName} value={consultant} onChange={setConsultant} />}
      <fieldset className="rounded-2xl border border-line p-4 sm:p-5">
        <legend className="sr-only">ما را به دوستان و آشنایان خود پیشنهاد می‌کنید؟</legend>
        <p className="font-bold" aria-hidden="true">
          ما را به دوستان و آشنایان خود پیشنهاد می‌کنید؟
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:max-w-sm">
          {([
            [true, "بله"],
            [false, "نه"],
          ] as const).map(([v, label]) => (
            <label key={label} className={`choice-pill ${recommend === v ? "is-on" : ""}`}>
              <input type="radio" className="sr-only" name="recommend" checked={recommend === v} onChange={() => setRecommend(v)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block rounded-2xl border border-line p-4 sm:p-5">
        <span className="font-bold">اگر چیزی می‌خواهید بگویید</span>
        <span className="mr-1 text-sm text-muted">(اختیاری)</span>
        <textarea className="field mt-3 min-h-28" value={comment} maxLength={MAX_SURVEY_COMMENT} onChange={(e) => setComment(e.target.value)} placeholder="چه چیزی خوب بود و چه چیزی را بهتر کنیم؟" />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full !py-3.5 sm:w-auto sm:min-w-48" disabled={busy}>
        {busy && <Spinner />}
        {busy ? "در حال ثبت…" : "ثبت نظر"}
      </button>
    </form>
  );
}

/** An answer already given, as the patient sees it. */
export function SurveyAnswer({ survey }: { survey: SurveyView }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2" data-survey-answer>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
        <dt className="text-muted">تجربهٔ کلی</dt>
        <dd>
          <Stars value={survey.overall ?? 0} label="تجربهٔ کلی" />
        </dd>
      </div>
      {survey.doctor != null && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
          <dt className="text-muted">پزشک</dt>
          <dd>
            <Stars value={survey.doctor} label="پزشک" />
          </dd>
        </div>
      )}
      {survey.consultant != null && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
          <dt className="text-muted">اکانت منیجر</dt>
          <dd>
            <Stars value={survey.consultant} label="اکانت منیجر" />
          </dd>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
        <dt className="text-muted">پیشنهاد به دیگران</dt>
        <dd className="font-semibold">{survey.recommend ? "بله" : "نه"}</dd>
      </div>
      {survey.comment && (
        <div className="rounded-xl bg-canvas px-4 py-3 sm:col-span-2">
          <dt className="text-muted">توضیحات</dt>
          <dd className="mt-1 whitespace-pre-line leading-7">{survey.comment}</dd>
        </div>
      )}
    </dl>
  );
}
