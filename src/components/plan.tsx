"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, RotateCcw, Send, Trash2 } from "lucide-react";
import { ApiError, addPlanItem, displayName, listTreatments, removePlanItem, setPlanItemStatus, setPlanSummary, submitPlan, type Case, type CatalogItem, type PlanItem, type PlanItemInput, type TreatmentPlan, type User } from "@/lib/api";
import { amountDigits, formatAmount, formatJalali, formatToman, toFa } from "@/lib/format";
import { AREAS, AREA_LABEL, PERMANENT_TEETH, PRIMARY_TEETH, SURFACES, fullName, isArea, surfaceLabel, toothByFdi, type Surface } from "@/lib/teeth";
import { ARCHES, TREATMENT_BY_ID, archOrder, optionText } from "@/lib/treatments";
import LocationPicker from "@/components/LocationPicker";
import { DiagnosisView } from "@/components/records";
import Spinner from "@/components/Spinner";

// A treatment plan has three parts: what the dentist found (the diagnosis of the case), what they
// propose, and what has been done. The patient and the account manager only read it; the main
// doctor of the case edits it.

const surfacesText = (fdi: number, surfaces?: Surface[]) => {
  const tooth = toothByFdi(fdi);
  return tooth && surfaces?.length ? surfaces.map((s) => surfaceLabel(tooth, s).name).join("، ") : "";
};

function ToothTag({ fdi, more }: { fdi: number; more?: number }) {
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-bold text-brand-700" title={toothByFdi(fdi) ? fullName(toothByFdi(fdi)!) : undefined}>
      {toFa(fdi)}
      {more ? <span className="absolute -left-1.5 -top-1.5 rounded-full bg-brand-600 px-1 text-[10px] leading-4 text-white">+{toFa(more)}</span> : null}
    </span>
  );
}

const list = (teeth: number[]) => teeth.map(toFa).join("، ");

/** Where an item is done and what was chosen for it, in words. */
function itemDetails(i: PlanItem): string[] {
  const teeth = i.teeth ?? (i.fdi ? [i.fdi] : []);
  const out: string[] = [];
  if (i.pontics?.length) {
    const ordered = archOrder(teeth);
    out.push(`از دندان ${toFa(ordered[0])} تا ${toFa(ordered[ordered.length - 1])}، ${toFa(teeth.length)} واحد`, `پایه: ${list(ordered.filter((f) => !i.pontics!.includes(f)))}`, `پونتیک: ${list(ordered.filter((f) => i.pontics!.includes(f)))}`);
  } else if (teeth.length > 1) out.push(`دندان‌های ${list(archOrder(teeth))}`);
  else if (teeth.length === 1 && toothByFdi(teeth[0])) out.push(fullName(toothByFdi(teeth[0])!));
  if (i.arches?.length) out.push(i.arches.map((a) => ARCHES.find(([id]) => id === a)?.[1] ?? a).join(" و "));
  if (i.areas?.length) out.push(i.areas.filter(isArea).map((a) => AREA_LABEL[a]).join("، "));
  if (teeth.length === 1) {
    const sides = surfacesText(teeth[0], i.surfaces);
    if (sides) out.push(`سطوح: ${sides}`);
  }
  out.push(...optionText(TREATMENT_BY_ID[i.treatment], i.options));
  return out;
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
          {i.fdi ? <ToothTag fdi={i.fdi} more={(i.teeth?.length ?? 1) - 1} /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-canvas text-xs text-muted">{i.arches?.length ? "فک" : "کلی"}</span>}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{i.title}</p>
            <p className="text-xs leading-5 text-muted" data-item-details>
              {[...itemDetails(i), i.completedAt ? `انجام‌شده در ${formatJalali(i.completedAt)}` : ""].filter(Boolean).join(" | ")}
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
  itemActions?: (i: PlanItem) => ReactNode;
}

export function PlanView({ plan, c, doctors, itemActions }: ViewProps) {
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

      <Section title="تشخیص پزشک" hint="آنچه پزشک پس از مشاوره در فرم تشخیص ثبت کرده است.">
        {c?.diagnosis ? <DiagnosisView diagnosis={c.diagnosis} doctors={doctors} /> : <p className="text-sm text-muted">تشخیصی برای این مشاوره ثبت نشده است.</p>}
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
  me: User;
  onChange: () => void;
  /** the patient, whose age decides which teeth the picker shows */
  person?: { birthYear?: number } | null;
}

/** The main doctor writes the plan: a summary, priced treatments, and which of them are done. */
export function PlanEditor({ c, plan, doctors, me, onChange, person = null }: EditorProps) {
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

      {treatments && <ItemForm treatments={treatments} onAdd={add} person={person} />}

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
              {busy && <Spinner />}{busy ? "در حال ارسال…" : "ارسال طرح درمان برای بیمار"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Chips<T extends string>({ label, options, value, onChange, many }: { label: string; options: readonly (readonly [T, string])[]; value: T[]; onChange: (next: T[]) => void; many?: boolean }) {
  return (
    <div role={many ? "group" : "radiogroup"} aria-label={label}>
      <p className="text-sm font-semibold">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([id, text]) => {
          const on = value.includes(id);
          return (
            <button
              key={id}
              type="button"
              role={many ? undefined : "radio"}
              aria-checked={many ? undefined : on}
              aria-pressed={many ? on : undefined}
              data-choice={id}
              onClick={() => onChange(many ? (on ? value.filter((x) => x !== id) : [...value, id]) : [id])}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:border-brand-300"}`}
            >
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const toothOptions = (teeth: typeof PERMANENT_TEETH) =>
  teeth.map((x) => (
    <option key={x.fdi} value={x.fdi}>
      {toFa(x.fdi)} – {fullName(x)}
    </option>
  ));

/** The neighbouring permanent teeth from one tooth to another along the same arch, or null. */
function spanOf(from: number, to: number): number[] | null {
  const a = toothByFdi(from);
  const b = toothByFdi(to);
  if (!a || !b || a.arch !== b.arch) return null;
  const line = archOrder(PERMANENT_TEETH.filter((t) => t.arch === a.arch).map((t) => t.fdi));
  const [i, j] = [line.indexOf(from), line.indexOf(to)].sort((x, y) => x - y);
  return line.slice(i, j + 1);
}

/** Adds one treatment. What it asks for depends on the treatment: a tooth, several, a bridge's span, a jaw, parts of the mouth, and its own choices. */
function ItemForm({ treatments, onAdd, person }: { treatments: CatalogItem[]; onAdd: (input: PlanItemInput) => Promise<string | null>; person: { birthYear?: number } | null }) {
  const [treatment, setTreatment] = useState(treatments[0].id);
  const t = treatments.find((x) => x.id === treatment) ?? treatments[0];
  const [title, setTitle] = useState("");
  const [tooth, setTooth] = useState("");
  const [teeth, setTeeth] = useState<number[]>([]);
  const [spanFrom, setSpanFrom] = useState("");
  const [spanTo, setSpanTo] = useState("");
  const [pontics, setPontics] = useState<number[]>([]);
  const [arches, setArches] = useState<string[]>(["upper"]);
  const [areas, setAreas] = useState<string[]>([]);
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const [options, setOptions] = useState<Record<string, string>>({});
  // starts from the clinic's usual price (for every unit); the doctor may change it for this patient
  const [price, setPrice] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const span = useMemo(() => (spanFrom && spanTo ? spanOf(Number(spanFrom), Number(spanTo)) : null), [spanFrom, spanTo]);
  const units = t.where === "tooth" ? 1 : t.where === "teeth" ? teeth.length : t.where === "span" ? span?.length ?? 0 : t.where === "arch" ? arches.length : 1;
  const usual = t.price ? (t.perUnit ? t.price * Math.max(1, units) : t.price) : 0;
  const value = price === null ? usual : Number(amountDigits(price));
  const chosen = tooth ? toothByFdi(Number(tooth)) : undefined;

  function choose(id: string) {
    setTreatment(id);
    setOptions({});
    setPrice(null);
    setPontics([]);
    setSurfaces([]);
  }
  function setSpan(from: string, to: string) {
    setSpanFrom(from);
    setSpanTo(to);
    // the teeth between the two ends are the ones usually replaced
    const s = from && to ? spanOf(Number(from), Number(to)) : null;
    setPontics(s && s.length > 2 ? s.slice(1, -1) : s ? [s[s.length - 1]] : []);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const where = t.where;
    const input: PlanItemInput = {
      treatment,
      title: treatment === "other" ? title : undefined,
      fdi: where === "tooth" && tooth ? Number(tooth) : undefined,
      teeth: where === "teeth" ? teeth : where === "span" ? span ?? [] : undefined,
      pontics: where === "span" ? pontics : undefined,
      arches: where === "arch" ? arches : undefined,
      areas: where === "areas" ? areas : undefined,
      surfaces: t.surfaces ? surfaces : undefined,
      options: t.options?.length ? Object.fromEntries(t.options.map((o) => [o.id, options[o.id] ?? o.choices[0][0]])) : undefined,
      price: value,
      note,
    };
    const refused = await onAdd(input);
    setError(refused);
    if (refused) return;
    setTitle("");
    setTooth("");
    setTeeth([]);
    setSpan("", "");
    setSurfaces([]);
    setPrice(null);
    setNote("");
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 rounded-2xl border border-line bg-canvas p-4" data-item-form={treatment}>
      <p className="font-bold">افزودن درمان</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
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
        {treatment === "other" && (
          <label className="block text-sm font-semibold">
            عنوان درمان
            <input className="field mt-2" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        )}

        {/* where: one tooth */}
        {t.where === "tooth" && (
          <label className="block text-sm font-semibold">
            دندان{!t.tooth && <span className="font-normal text-muted"> (اختیاری)</span>}
            <select className="field mt-2" value={tooth} onChange={(e) => setTooth(e.target.value)} data-field="tooth">
              <option value="">{t.tooth ? "انتخاب کنید" : "بدون دندان مشخص"}</option>
              <optgroup label="دندان‌های دائمی">{toothOptions(PERMANENT_TEETH)}</optgroup>
              <optgroup label="دندان‌های شیری">{toothOptions(PRIMARY_TEETH)}</optgroup>
            </select>
          </label>
        )}

        {/* where: a bridge from one tooth to another */}
        {t.where === "span" && (
          <div className="grid grid-cols-2 gap-3 sm:col-span-2" data-span>
            <label className="block text-sm font-semibold">
              از دندان
              <select className="field mt-2" value={spanFrom} onChange={(e) => setSpan(e.target.value, spanTo)} data-field="span-from">
                <option value="">انتخاب کنید</option>
                {toothOptions(PERMANENT_TEETH)}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              تا دندان
              <select className="field mt-2" value={spanTo} onChange={(e) => setSpan(spanFrom, e.target.value)} data-field="span-to">
                <option value="">انتخاب کنید</option>
                {toothOptions(PERMANENT_TEETH)}
              </select>
            </label>
            {spanFrom && spanTo && !span && <p className="col-span-2 text-sm text-danger">دو سر بریج باید در یک فک باشند.</p>}
            {span && (
              <div className="col-span-2">
                <p className="text-sm font-semibold">
                  واحدهای بریج <span className="font-normal text-muted">(روی هر دندان بزنید تا پایه یا پونتیک شود)</span>
                </p>
                <div className="mt-2 flex flex-wrap gap-2" dir="ltr">
                  {span.map((f) => {
                    const replaced = pontics.includes(f);
                    return (
                      <button key={f} type="button" data-unit={f} aria-pressed={replaced} onClick={() => setPontics((v) => (replaced ? v.filter((x) => x !== f) : [...v, f]))} className={`flex min-w-16 flex-col items-center rounded-xl border px-2.5 py-1.5 text-sm transition-colors ${replaced ? "border-dashed border-amber-600 bg-amber-50 text-amber-800" : "border-brand-600 bg-brand-600 text-white"}`}>
                        <span className="font-bold">{toFa(f)}</span>
                        <span className="text-xs">{replaced ? "پونتیک" : "پایه"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* where: a jaw */}
        {t.where === "arch" && <Chips label="فک" options={ARCHES} value={arches as ("upper" | "lower")[]} onChange={setArches} many />}

        {/* where: parts of the mouth, if any */}
        {t.where === "areas" && (
          <Chips label="ناحیه (اختیاری)" options={AREAS.filter((a) => a.group === "mouth" || a.group === "quadrant").map((a) => [a.id, a.label] as const)} value={areas as never[]} onChange={setAreas} many />
        )}

        {/* the treatment's own choices */}
        {t.options?.map((o) => (
          <Chips key={o.id} label={o.label} options={o.choices} value={[options[o.id] ?? o.choices[0][0]]} onChange={([v]) => setOptions((x) => ({ ...x, [o.id]: v }))} />
        ))}

        {t.surfaces && chosen && (
          <div className="sm:col-span-2">
            <p className="text-sm font-semibold">
              سطوح <span className="font-normal text-muted">(اختیاری)</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {SURFACES.map((x) => {
                const on = surfaces.includes(x);
                return (
                  <button key={x} type="button" aria-pressed={on} onClick={() => setSurfaces((v) => (on ? v.filter((y) => y !== x) : [...v, x]))} className={`rounded-full border px-3 py-1 text-sm transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:border-brand-300"}`}>
                    {surfaceLabel(chosen, x).name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* where: several teeth, chosen on the chart */}
      {t.where === "teeth" && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold">
            {t.tooth ? "دندان‌ها" : "دندان‌ها (اختیاری)"} <span className="font-normal text-muted">(روی نمودار بزنید؛ برای هر دندان یک واحد)</span>
          </p>
          <LocationPicker teeth={teeth} areas={[]} onChange={(next) => setTeeth(next.teeth)} person={person} withAreas={false} hint="روی دندان‌هایی بزنید که این درمان برایشان انجام می‌شود." />
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          هزینهٔ تقریبی (تومان){t.perUnit && units > 1 && <span className="font-normal text-muted"> برای {toFa(units)} واحد</span>}
          <input className="field mt-2 text-left tabular-nums" dir="ltr" inputMode="numeric" value={value ? formatAmount(value) : ""} onChange={(e) => setPrice(e.target.value)} placeholder="۲٬۵۰۰٬۰۰۰" data-field="price" />
        </label>
        <label className="block text-sm font-semibold">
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
            {usual === value && t.price ? (t.perUnit && units > 1 ? `، ${toFa(units)} × تعرفهٔ کلینیک` : "، طبق تعرفهٔ کلینیک") : ""}
          </span>
        )}
      </div>
    </form>
  );
}
