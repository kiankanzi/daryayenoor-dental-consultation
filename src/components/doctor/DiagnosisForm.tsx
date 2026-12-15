"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import LocationPicker from "@/components/LocationPicker";
import { ApiError, saveDiagnosis, type Case, type FindingInput, type User } from "@/lib/api";
import { toFa } from "@/lib/format";
import { whereText } from "@/lib/teeth";
import { CATEGORY_LABEL, FINDING_STATES, STATE_BY_ID, type StateCategory } from "@/lib/tooth-states";
import Spinner from "@/components/Spinner";

const CATEGORIES: StateCategory[] = ["disease", "gum", "presence", "restoration"];
const blank = (): FindingInput => ({ state: "caries", teeth: [], areas: [], note: "" });

/**
 * The main doctor's decision on a case, as a form: a summary in words and the findings, each on
 * the teeth pointed at or on a whole area. The patient's chart is drawn from what is saved here.
 */
export default function DiagnosisForm({ c, patient, onSaved }: { c: Case; patient: User; onSaved: () => void }) {
  const saved = c.diagnosis;
  const [summary, setSummary] = useState(saved?.summary ?? "");
  const [findings, setFindings] = useState<FindingInput[]>(() => (saved?.findings ?? []).filter((f) => !f.removedAt).map((f) => ({ id: f.id, state: f.state, teeth: f.teeth, areas: f.areas, note: f.note ?? "" })));
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  // what follows the diagnosis: a treatment plan, or nothing, which ends the consultation here
  const [noPlan, setNoPlan] = useState(saved?.noPlan ?? false);
  const set = (i: number, change: Partial<FindingInput>) => {
    setDone(false);
    setError(null);
    setFindings((list) => list.map((f, n) => (n === i ? { ...f, ...change } : f)));
  };
  function add() {
    setDone(false);
    setError(null);
    setFindings((list) => [...list, blank()]);
    setOpen(findings.length);
  }
  function remove(i: number) {
    setDone(false);
    setError(null);
    setFindings((list) => list.filter((_, n) => n !== i));
    setOpen(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (noPlan && !window.confirm("با ثبت این تشخیص، مشاوره بسته می‌شود و بیمار و اکانت منیجر باخبر می‌شوند. ادامه می‌دهید؟")) return;
    setBusy(true);
    setError(null);
    try {
      await saveDiagnosis(c.id, { summary, findings, noPlan });
      setOpen(null);
      setDone(true);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ثبت تشخیص انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6" data-diagnosis-form>
      <div>
        <label htmlFor="diagnosis-summary" className="block text-sm font-semibold">
          خلاصهٔ تشخیص
        </label>
        <textarea
          id="diagnosis-summary"
          className="field mt-2 min-h-28"
          value={summary}
          onChange={(e) => {
            setDone(false);
            setError(null);
            setSummary(e.target.value);
          }}
          placeholder="جمع‌بندی شما از مشاوره به زبان ساده؛ بیمار این متن را می‌بیند."
        />
      </div>

      <div>
        <p className="text-sm font-semibold">یافته‌ها</p>
        <p className="mt-1 text-sm text-muted">هر یافته را جداگانه ثبت کنید و دندان یا ناحیهٔ آن را مشخص کنید. یافته‌ها روی نمودار دندان بیمار نمایش داده می‌شوند.</p>
        <div className="mt-3 space-y-3">
          {findings.map((f, i) => {
            const state = STATE_BY_ID[f.state];
            if (i !== open)
              return (
                <div key={i} className="flex items-start gap-3 rounded-2xl border border-line px-4 py-3" data-finding-summary>
                  <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: state?.color }} aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold">{state?.label}</p>
                    <p className="text-muted">{[whereText(f.teeth, f.areas, toFa) || "محل مشخص نشده است", f.note?.trim()].filter(Boolean).join(" | ")}</p>
                  </div>
                  <button type="button" onClick={() => setOpen(i)} aria-label={`ویرایش یافتهٔ ${toFa(i + 1)}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-50 hover:text-brand-600">
                    <Pencil size={16} />
                  </button>
                  <button type="button" onClick={() => remove(i)} aria-label={`حذف یافتهٔ ${toFa(i + 1)}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-50 hover:text-danger">
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            return (
              <fieldset key={i} className="fade space-y-4 rounded-2xl border-[1.5px] border-brand-200 bg-brand-50/30 p-4 sm:p-5" data-finding-open>
                <legend className="flex items-center gap-2 px-1 text-sm font-bold">
                  یافتهٔ {toFa(i + 1)}
                  <button type="button" onClick={() => remove(i)} className="mr-2 text-xs font-semibold text-muted underline underline-offset-4 hover:text-danger">
                    حذف
                  </button>
                </legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    نوع یافته
                    <select className="field mt-2 bg-white" value={f.state} onChange={(e) => set(i, { state: e.target.value })}>
                      {CATEGORIES.map((cat) => (
                        <optgroup key={cat} label={CATEGORY_LABEL[cat]}>
                          {FINDING_STATES.filter((x) => x.category === cat).map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-semibold">
                    توضیح <span className="font-normal text-muted">(اختیاری)</span>
                    <input className="field mt-2 bg-white" value={f.note ?? ""} onChange={(e) => set(i, { note: e.target.value })} placeholder="مثلاً: پوسیدگی عمیق نزدیک به عصب" />
                  </label>
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold">کجای دهان</p>
                  <LocationPicker teeth={f.teeth} areas={f.areas} person={patient} onChange={(where) => set(i, where)} hint="ناحیه را انتخاب کنید یا روی دندان‌ها بزنید." />
                </div>
                <button type="button" className="btn btn-quiet !py-2 text-sm" onClick={() => setOpen(null)}>
                  تأیید این یافته
                </button>
              </fieldset>
            );
          })}
          <button type="button" onClick={add} className="btn w-full border-[1.5px] border-dashed border-brand-200 text-brand-600 hover:bg-brand-50" data-add-finding>
            <Plus size={18} />
            افزودن یافته
          </button>
        </div>
      </div>

      <fieldset className="rounded-2xl border border-line p-4" data-next-step>
        <legend className="px-1 text-sm font-semibold">پس از این تشخیص</legend>
        <div role="radiogroup" aria-label="پس از این تشخیص" className="grid gap-2 sm:grid-cols-2">
          {(
            [
              [false, "طرح درمان لازم است", "درمان‌ها و هزینهٔ تقریبی آن‌ها را در بخش «طرح درمان» می‌نویسید."],
              [true, "طرح درمانی لازم نیست", "مشاوره با ثبت همین تشخیص بسته می‌شود و بیمار و اکانت منیجر باخبر می‌شوند."],
            ] as const
          ).map(([value, title, hint]) => (
            <button
              key={title}
              type="button"
              role="radio"
              aria-checked={noPlan === value}
              data-no-plan-choice={value ? "yes" : "no"}
              onClick={() => {
                setNoPlan(value);
                setDone(false);
                setError(null);
              }}
              className={`rounded-xl border-[1.5px] px-4 py-3 text-right transition-colors ${noPlan === value ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}
            >
              <span className="block font-bold">{title}</span>
              <span className="mt-0.5 block text-xs leading-5 text-muted">{hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <Spinner />}
          {busy ? "در حال ثبت…" : noPlan ? "ثبت تشخیص و پایان مشاوره" : saved ? "به‌روزرسانی تشخیص" : "ثبت تشخیص"}
        </button>
        {done && (
          <p role="status" className="text-sm font-semibold text-emerald-700">
            تشخیص ثبت شد و روی نمودار دندان بیمار نمایش داده می‌شود.
          </p>
        )}
        {!done && <p className="text-sm text-muted">{noPlan ? "مشاوره پس از ثبت بسته می‌شود. اگر بعداً درمانی لازم شد، اکانت منیجر می‌تواند آن را بازگشایی کند." : "پس از ثبت، بیمار و اکانت منیجر او باخبر می‌شوند. طرح درمان و هزینه‌ها در بخش «طرح درمان» نوشته می‌شود."}</p>}
      </div>
    </form>
  );
}
