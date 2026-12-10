"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import ToothChart, { type ChartView } from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import TeamPicker from "@/components/consultant/TeamPicker";
import BookingForm from "@/components/consultant/BookingForm";
import { ApiError, createCase, type Case, type User } from "@/lib/api";
import { COMPLAINT_TAGS, DURATIONS, GOAL_SUGGESTIONS, SEVERITIES, type Severity } from "@/lib/case-meta";
import { toFa } from "@/lib/format";
import type { Dentition } from "@/lib/teeth";

const STEPS = ["مشکل بیمار", "انتظار بیمار", "تیم درمان", "رزرو نوبت"];
const VIEWS = [
  ["occlusal", "نمای بالا"],
  ["frontal", "نمای روبه‌رو"],
] as const;
const DENTITIONS = [
  ["permanent", "دائمی"],
  ["primary", "شیری"],
] as const;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-semibold transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line text-muted hover:border-brand-300 hover:text-ink"}`}>
      {children}
    </button>
  );
}

/** Opens a case on the patient's behalf: the problem, what they hope for, who treats it, and the first call. */
export default function CaseWizard({ patientId, doctors, dentition: initialDentition, onDone, onCancel }: { patientId: string; doctors: User[]; dentition: Dentition; onDone: () => void; onCancel: () => void }) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [duration, setDuration] = useState<string>();
  const [severity, setSeverity] = useState<Severity>();
  const [teeth, setTeeth] = useState<number[]>([]);
  const [unsure, setUnsure] = useState(false);
  const [view, setView] = useState<ChartView>("occlusal");
  const [dentition, setDentition] = useState<Dentition>(initialDentition);
  const [fullCheckup, setFullCheckup] = useState(false);
  const [goal, setGoal] = useState("");
  const [team, setTeam] = useState<string[]>([]);
  const [lead, setLead] = useState<string>();
  const [created, setCreated] = useState<Case | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const c = await createCase(patientId, {
        title,
        complaint: { text, tags, duration, severity, teeth: unsure ? [] : teeth, unsureTooth: unsure },
        goal: { fullCheckup, text: fullCheckup ? "" : goal },
        doctorIds: team,
        leadDoctorId: lead,
      });
      setCreated(c);
      if (team.length === 0) onDone();
      else setStep(3);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ایجاد پرونده انجام نشد. دوباره تلاش کنید.");
      // the problem is described in the first step
      if (e instanceof ApiError) setStep(0);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fade">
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
          <div>
            <label htmlFor="case-text" className="block text-sm font-semibold">
              شرح مشکل از زبان بیمار
            </label>
            <textarea id="case-text" className="field mt-2 min-h-28" value={text} onChange={(e) => setText(e.target.value)} placeholder="مثلاً: دندان عقب سمت راست هنگام جویدن درد می‌گیرد." />
          </div>
          <div>
            <p className="text-sm font-semibold">نوع مشکل</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COMPLAINT_TAGS.map((t) => (
                <Chip key={t} on={tags.includes(t)} onClick={() => setTags((v) => toggle(v, t))}>
                  {t}
                </Chip>
              ))}
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold">از چه زمانی</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {DURATIONS.map((d) => (
                  <Chip key={d} on={duration === d} onClick={() => setDuration(duration === d ? undefined : d)}>
                    {d}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold">شدت</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SEVERITIES.map(([id, label]) => (
                  <Chip key={id} on={severity === id} onClick={() => setSeverity(severity === id ? undefined : id)}>
                    {label}
                  </Chip>
                ))}
              </div>
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-semibold">کدام دندان‌ها</p>
              <Chip on={unsure} onClick={() => setUnsure((v) => !v)}>
                دندان مشخص نیست
              </Chip>
              {!unsure && (
                <div className="mr-auto flex flex-wrap gap-2">
                  <Segmented label="نوع دندان‌ها" options={DENTITIONS} value={dentition} onChange={setDentition} />
                  <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
                </div>
              )}
            </div>
            {!unsure && (
              <div className="mt-3 rounded-2xl border border-line p-4">
                <p className="mb-2 text-center text-sm text-muted">{teeth.length ? `دندان‌های انتخاب‌شده: ${[...teeth].sort().map((f) => toFa(f)).join("، ")}` : "روی دندان‌هایی که بیمار از آن‌ها شکایت دارد بزنید."}</p>
                <ToothChart marks={[]} dentition={dentition} view={view} picker={{ selected: teeth, onToggle: (fdi) => setTeeth((v) => toggle(v, fdi)) }} />
              </div>
            )}
          </div>
          <div>
            <label htmlFor="case-title" className="block text-sm font-semibold">
              عنوان پرونده <span className="font-normal text-muted">(اختیاری)</span>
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
          <p className="text-muted">دندانپزشکان و متخصصان این پرونده را انتخاب کنید. می‌توانید بعداً هم پزشک اضافه کنید.</p>
          <TeamPicker
            doctors={doctors}
            value={team}
            lead={lead}
            onChange={(ids, l) => {
              setTeam(ids);
              setLead(l);
            }}
          />
        </div>
      )}

      {step === 3 && created && (
        <div key="s3" className="rise space-y-4">
          <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">پروندهٔ «{created.title}» ایجاد شد. اکنون می‌توانید نوبت مشاوره را رزرو کنید.</p>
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
            <button type="button" className="btn btn-primary" disabled={busy} onClick={create}>
              {busy ? "در حال ایجاد…" : team.length ? "ایجاد پرونده و رزرو نوبت" : "ایجاد پرونده"}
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
