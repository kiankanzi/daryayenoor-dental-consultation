"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, RotateCcw, Send, Trash2 } from "lucide-react";
import { ApiError, addPlanItem, displayName, listTreatments, removePlanItem, setPlanItemStatus, setPlanSummary, submitPlan, type Case, type CatalogItem, type PlanItem, type PlanItemInput, type TreatmentPlan, type User } from "@/lib/api";
import { amountDigits, formatAmount, formatJalali, formatToman, toFa } from "@/lib/format";
import { PERMANENT_TEETH, PRIMARY_TEETH, SURFACES, fullName, surfaceLabel, toothByFdi, type Surface } from "@/lib/teeth";
import { STATE_BY_ID, type ToothMark } from "@/lib/tooth-states";

// A treatment plan has three parts: what the dentist found (taken from the tooth chart),
// what they propose, and what has been done. The patient and the consultant only read it;
// the lead doctor of the case edits it.

const surfacesText = (fdi: number, surfaces?: Surface[]) => {
  const tooth = toothByFdi(fdi);
  return tooth && surfaces?.length ? surfaces.map((s) => surfaceLabel(tooth, s).name).join("، ") : "";
};

function ToothTag({ fdi }: { fdi: number }) {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-bold text-brand-700" title={toothByFdi(fdi) ? fullName(toothByFdi(fdi)!) : undefined}>
      {toFa(fdi)}
    </span>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h4 className="font-bold">{title}</h4>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Items({ items, actions }: { items: PlanItem[]; actions?: (i: PlanItem) => ReactNode }) {
  return (
    <ul className="divide-y divide-line rounded-2xl border border-line">
      {items.map((i) => (
        <li key={i.id} className="rise flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-3 sm:px-4">
          {i.fdi ? <ToothTag fdi={i.fdi} /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-canvas text-xs text-muted">کلی</span>}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{i.title}</p>
            <p className="text-xs text-muted">
              {[i.fdi && toothByFdi(i.fdi) ? fullName(toothByFdi(i.fdi)!) : "", i.fdi ? surfacesText(i.fdi, i.surfaces) : "", i.completedAt ? `انجام‌شده در ${formatJalali(i.completedAt)}` : ""].filter(Boolean).join(" | ")}
            </p>
            {i.note && <p className="mt-0.5 text-sm leading-6">{i.note}</p>}
          </div>
          <div className="flex w-full items-center gap-2 ps-12 sm:w-auto sm:ps-0">
            <p className="whitespace-nowrap font-bold tabular-nums">{formatToman(i.price)}</p>
            {actions && <div className="ms-auto flex items-center gap-1 sm:ms-1">{actions(i)}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}

interface ViewProps {
  plan: TreatmentPlan;
  c?: Case;
  doctors: User[];
  /** the patient's chart records; confirmed findings are listed as the existing status */
  marks: ToothMark[];
  itemActions?: (i: PlanItem) => ReactNode;
}

export function PlanView({ plan, c, doctors, marks, itemActions }: ViewProps) {
  const existing = marks.filter((m) => m.layer === "existing" && !m.locked).sort((a, b) => a.fdi - b.fdi);
  const proposed = plan.items.filter((i) => i.status === "proposed");
  const completed = plan.items.filter((i) => i.status === "completed");
  const sum = (items: PlanItem[]) => items.reduce((s, i) => s + i.price, 0);
  return (
    <article>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div>
          <h3 className="text-lg font-bold">طرح درمان{c ? `: ${c.title}` : ""}</h3>
          <p className="text-xs text-muted">
            {displayName(doctors.find((d) => d.id === plan.doctorId))}
            {plan.submittedAt ? `، ارسال‌شده در ${formatJalali(plan.submittedAt)}` : ""}
          </p>
        </div>
        <span className={`mr-auto rounded-full px-2.5 py-1 text-xs font-semibold ${plan.submittedAt ? "bg-emerald-50 text-emerald-700" : "bg-note text-note-ink"}`}>{plan.submittedAt ? "ارسال‌شده برای بیمار" : "پیش‌نویس، هنوز برای بیمار ارسال نشده"}</span>
      </div>
      {plan.summary && <p className="mt-3 whitespace-pre-line rounded-2xl bg-brand-50 px-4 py-3 text-sm leading-7">{plan.summary}</p>}

      <Section title="وضعیت موجود" hint="یافته‌های دندانپزشک که روی نمودار دندان ثبت شده است.">
        {existing.length === 0 ? (
          <p className="text-sm text-muted">یافته‌ای روی نمودار ثبت نشده است.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {existing.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:px-4">
                <ToothTag fdi={m.fdi} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    <span className="ml-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: STATE_BY_ID[m.state]?.color }} />
                    {STATE_BY_ID[m.state]?.label}
                  </p>
                  <p className="text-xs text-muted">{[toothByFdi(m.fdi) ? fullName(toothByFdi(m.fdi)!) : "", surfacesText(m.fdi, m.surfaces)].filter(Boolean).join(" | ")}</p>
                  {m.note && <p className="mt-0.5 text-sm leading-6">{m.note}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="درمان‌های پیشنهادی">{proposed.length === 0 ? <p className="text-sm text-muted">{completed.length ? "همهٔ درمان‌های پیشنهادی انجام شده است." : "هنوز درمانی پیشنهاد نشده است."}</p> : <Items items={proposed} actions={itemActions} />}</Section>

      {completed.length > 0 && (
        <Section title="درمان‌های انجام‌شده">
          <Items items={completed} actions={itemActions} />
        </Section>
      )}

      {plan.items.length > 0 && (
        <dl className="mt-5 space-y-1.5 border-t border-line pt-4 text-sm">
          {completed.length > 0 && (
            <>
              <Row label="هزینهٔ درمان‌های انجام‌شده" value={formatToman(sum(completed))} />
              <Row label="هزینهٔ درمان‌های باقی‌مانده" value={formatToman(sum(proposed))} />
            </>
          )}
          <div className="flex items-baseline justify-between gap-3 text-base font-bold">
            <dt>جمع هزینهٔ تقریبی طرح درمان</dt>
            <dd className="whitespace-nowrap tabular-nums text-brand-700">{formatToman(sum(plan.items))}</dd>
          </div>
        </dl>
      )}
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-muted">
      <dt>{label}</dt>
      <dd className="whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  );
}

interface EditorProps {
  c: Case;
  plan: TreatmentPlan | undefined;
  doctors: User[];
  marks: ToothMark[];
  me: User;
  onChange: () => void;
}

/** The lead doctor writes the plan: a summary, priced treatments, and which of them are done. */
export function PlanEditor({ c, plan, doctors, marks, me, onChange }: EditorProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(plan?.summary ?? "");
  const [savedSummary, setSavedSummary] = useState(false);
  // the clinic's treatments and usual prices
  const [treatments, setTreatments] = useState<CatalogItem[] | null>(null);
  useEffect(() => {
    listTreatments().then((all) => setTreatments(all.filter((t) => t.active)));
  }, []);

  async function run(work: () => Promise<unknown>) {
    setError(null);
    try {
      await work();
      onChange();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ذخیره انجام نشد.");
    }
  }
  /** Add a treatment; the refusal, if any, goes back to the form, which then keeps what was typed. */
  async function add(input: PlanItemInput): Promise<string | null> {
    setError(null);
    try {
      await addPlanItem(c.id, input);
      onChange();
      return null;
    } catch (e) {
      return e instanceof ApiError ? e.message : "افزودن درمان انجام نشد.";
    }
  }

  // before the first item there is no plan yet; show an empty one
  const shown: TreatmentPlan = plan ?? { id: "", caseId: c.id, patientId: c.patientId, doctorId: me.id, summary: "", items: [], createdAt: "", updatedAt: "" };

  return (
    <div>
      <PlanView
        plan={shown}
        c={c}
        doctors={doctors}
        marks={marks}
        itemActions={(i) => (
          <>
            {i.status === "proposed" ? (
              <button type="button" onClick={() => run(() => setPlanItemStatus(c.id, i.id, "completed"))} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">
                <Check size={14} />
                انجام شد
              </button>
            ) : (
              <button type="button" onClick={() => run(() => setPlanItemStatus(c.id, i.id, "proposed"))} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted hover:bg-brand-50">
                <RotateCcw size={14} />
                بازگشت به پیشنهادی
              </button>
            )}
            <button type="button" onClick={() => window.confirm(`«${i.title}» از طرح درمان حذف می‌شود. ادامه می‌دهید؟`) && run(() => removePlanItem(c.id, i.id))} aria-label={`حذف ${i.title}`} className="grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-brand-50 hover:text-danger">
              <Trash2 size={15} />
            </button>
          </>
        )}
      />

      {treatments && <ItemForm treatments={treatments} onAdd={add} />}

      <div className="mt-6">
        <label className="block text-sm font-semibold">
          توضیح کلی برای بیمار
          <textarea
            className="field mt-2 min-h-24"
            value={summary}
            onChange={(e) => {
              setSummary(e.target.value);
              setSavedSummary(false);
            }}
            placeholder="جمع‌بندی مشاوره، ترتیب پیشنهادی درمان‌ها و نکاتی که بیمار باید بداند."
          />
        </label>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            className="btn btn-quiet !py-2 text-sm"
            disabled={summary.trim() === (plan?.summary ?? "")}
            onClick={() =>
              run(async () => {
                await setPlanSummary(c.id, summary);
                setSavedSummary(true);
              })
            }
          >
            ذخیرهٔ توضیح
          </button>
          {savedSummary && <span className="text-sm text-emerald-700">ذخیره شد.</span>}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50 p-4">
        {plan?.submittedAt ? (
          <p className="text-sm leading-7 text-brand-700">این طرح برای بیمار ارسال شده است. هر تغییری که بدهید بلافاصله در صفحهٔ بیمار و روی نمودار دندان او دیده می‌شود.</p>
        ) : (
          <>
            <p className="min-w-0 flex-1 text-sm leading-7 text-brand-700">تا زمانی که طرح را ارسال نکرده‌اید، بیمار آن را نمی‌بیند. با ارسال، درمان‌ها روی نمودار دندان بیمار هم نشان داده می‌شوند.</p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !plan?.items.length}
              onClick={async () => {
                setBusy(true);
                await run(async () => {
                  if (summary.trim() !== (plan?.summary ?? "")) await setPlanSummary(c.id, summary);
                  await submitPlan(c.id);
                });
                setBusy(false);
              }}
            >
              <Send size={17} className="-scale-x-100" />
              {busy ? "در حال ارسال…" : "ارسال طرح درمان برای بیمار"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ItemForm({ treatments, onAdd }: { treatments: CatalogItem[]; onAdd: (input: PlanItemInput) => Promise<string | null> }) {
  const [treatment, setTreatment] = useState(treatments[0].id);
  const [title, setTitle] = useState("");
  const [fdi, setFdi] = useState("");
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  // starts from the clinic's usual price; the doctor may change it for this patient
  const [price, setPrice] = useState(treatments[0].price ? String(treatments[0].price) : "");
  const [note, setNote] = useState("");
  const t = treatments.find((x) => x.id === treatment) ?? treatments[0];
  const tooth = fdi ? toothByFdi(Number(fdi)) : undefined;
  const bySurface = !!t.state && STATE_BY_ID[t.state]?.scope === "surface";
  const value = Number(amountDigits(price));
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const refused = await onAdd({ treatment, title: treatment === "other" ? title : undefined, fdi: fdi ? Number(fdi) : undefined, surfaces: bySurface ? surfaces : undefined, price: value, note });
    setError(refused);
    if (refused) return;
    setTitle("");
    setSurfaces([]);
    setPrice(t.price ? String(t.price) : "");
    setNote("");
  }
  function choose(id: string) {
    setTreatment(id);
    const next = treatments.find((x) => x.id === id);
    setPrice(next?.price ? String(next.price) : "");
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 rounded-2xl border border-line bg-canvas p-4">
      <p className="font-bold">افزودن درمان</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr]">
        <label className="block text-sm font-semibold">
          نوع درمان
          <select className="field mt-2" value={treatment} onChange={(e) => choose(e.target.value)}>
            {treatments.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          دندان{!t.tooth && <span className="font-normal text-muted"> (اختیاری)</span>}
          <select className="field mt-2" value={fdi} onChange={(e) => setFdi(e.target.value)}>
            <option value="">{t.tooth ? "انتخاب کنید" : "کل دهان / بدون دندان مشخص"}</option>
            <optgroup label="دندان‌های دائمی">
              {PERMANENT_TEETH.map((x) => (
                <option key={x.fdi} value={x.fdi}>
                  {toFa(x.fdi)} – {fullName(x)}
                </option>
              ))}
            </optgroup>
            <optgroup label="دندان‌های شیری">
              {PRIMARY_TEETH.map((x) => (
                <option key={x.fdi} value={x.fdi}>
                  {toFa(x.fdi)} – {fullName(x)}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          هزینهٔ تقریبی (تومان)
          <input className="field mt-2 text-left tabular-nums" dir="ltr" inputMode="numeric" value={value ? formatAmount(value) : ""} onChange={(e) => setPrice(e.target.value)} placeholder="۲٬۵۰۰٬۰۰۰" />
        </label>
        {treatment === "other" && (
          <label className="block text-sm font-semibold sm:col-span-2 lg:col-span-3">
            عنوان درمان
            <input className="field mt-2" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        )}
        {bySurface && tooth && (
          <div className="sm:col-span-2 lg:col-span-3">
            <p className="text-sm font-semibold">
              سطوح <span className="font-normal text-muted">(اختیاری)</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {SURFACES.map((s) => {
                const on = surfaces.includes(s);
                return (
                  <button key={s} type="button" aria-pressed={on} onClick={() => setSurfaces((v) => (on ? v.filter((x) => x !== s) : [...v, s]))} className={`rounded-full border px-3 py-1 text-sm transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:border-brand-300"}`}>
                    {surfaceLabel(tooth, s).name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <label className="block text-sm font-semibold sm:col-span-2 lg:col-span-3">
          یادداشت برای این درمان <span className="font-normal text-muted">(اختیاری)</span>
          <input className="field mt-2" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary !py-2.5 text-sm">
          افزودن به طرح درمان
        </button>
        {value > 0 && (
          <span className="text-sm text-muted">
            {formatToman(value)}
            {t.price === value && "، طبق تعرفهٔ کلینیک"}
          </span>
        )}
      </div>
    </form>
  );
}
