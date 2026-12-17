"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import LocationPicker from "@/components/LocationPicker";
import type { ProblemInput } from "@/lib/api";
import { COMPLAINT_TAGS, DURATIONS, SEVERITIES } from "@/lib/case-meta";
import { toFa } from "@/lib/format";
import { Where } from "@/components/Teeth";

export const emptyProblem = (): ProblemInput => ({ tags: [], text: "", teeth: [], areas: [], unsure: false });
export const isBlank = (p: ProblemInput) => !p.text.trim() && p.tags.length === 0 && p.teeth.length === 0 && p.areas.length === 0;

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="chip">
      {children}
    </button>
  );
}

interface Props {
  problems: ProblemInput[];
  onChange: (problems: ProblemInput[]) => void;
  person: { birthYear?: number } | null;
}

/**
 * What the patient complains of, one entry for each problem. One entry is open for writing at a
 * time; the others are shown as a line each. Where a problem is, is given by pointing at teeth or
 * naming an area; it is drawn on the patient's chart once the case is saved.
 */
export default function ProblemsEditor({ problems, onChange, person }: Props) {
  const [open, setOpen] = useState(0);
  const set = (i: number, change: Partial<ProblemInput>) => onChange(problems.map((p, n) => (n === i ? { ...p, ...change } : p)));
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  function add() {
    onChange([...problems, emptyProblem()]);
    setOpen(problems.length);
  }
  function remove(i: number) {
    const next = problems.filter((_, n) => n !== i);
    onChange(next.length ? next : [emptyProblem()]);
    setOpen(Math.max(0, Math.min(open > i ? open - 1 : open, next.length - 1)));
  }

  return (
    <div className="space-y-3" data-problems-editor>
      {problems.map((p, i) => {
        const severity = SEVERITIES.find(([id]) => id === p.severity)?.[1];
        if (i !== open)
          return (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-line bg-white px-4 py-3" data-problem-summary>
              <span className="nums mt-px w-4 shrink-0 text-sm text-faint">{toFa(i + 1)}.</span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{[p.tags.join("، "), p.text.trim()].filter(Boolean).join(": ") || "بدون توضیح"}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
                  <Where teeth={p.teeth} areas={p.areas} empty="محل مشخص نیست" />
                  {[p.duration, severity ? `شدت ${severity}` : ""].filter(Boolean).map((f) => (
                    <span key={f}>
                      <span aria-hidden="true" className="me-2 text-line-strong">|</span>
                      {f}
                    </span>
                  ))}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(i)} aria-label={`ویرایش مشکل ${toFa(i + 1)}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink">
                <Pencil size={16} />
              </button>
              <button type="button" onClick={() => remove(i)} aria-label={`حذف مشکل ${toFa(i + 1)}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-danger">
                <Trash2 size={16} />
              </button>
            </div>
          );
        return (
          <fieldset key={i} className="fade space-y-5 rounded-xl border border-line-strong bg-white p-4 sm:p-5" data-problem-open>
            <legend className="flex items-center gap-2 px-1 text-sm font-medium">
              مشکل {toFa(i + 1)}
              {problems.length > 1 && (
                <button type="button" onClick={() => remove(i)} className="ms-2 text-[0.8125rem] font-normal text-muted underline underline-offset-4 hover:text-danger">
                  حذف
                </button>
              )}
            </legend>
            <div>
              <label htmlFor={`problem-text-${i}`} className="block text-sm font-medium">
                شرح مشکل از زبان بیمار
              </label>
              <textarea id={`problem-text-${i}`} className="field mt-2 min-h-24 bg-white" value={p.text} onChange={(e) => set(i, { text: e.target.value })} placeholder="مثلاً: دندان عقب سمت راست هنگام جویدن درد می‌گیرد." />
            </div>
            <div>
              <p className="text-sm font-medium">نوع مشکل</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {COMPLAINT_TAGS.map((t) => (
                  <Chip key={t} on={p.tags.includes(t)} onClick={() => set(i, { tags: toggle(p.tags, t) })}>
                    {t}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-sm font-medium">از چه زمانی</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DURATIONS.map((d) => (
                    <Chip key={d} on={p.duration === d} onClick={() => set(i, { duration: p.duration === d ? undefined : d })}>
                      {d}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium">شدت</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {SEVERITIES.map(([id, label]) => (
                    <Chip key={id} on={p.severity === id} onClick={() => set(i, { severity: p.severity === id ? undefined : id })}>
                      {label}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">کجای دهان</p>
              <LocationPicker teeth={p.teeth} areas={p.areas} person={person} onChange={(where) => set(i, where)} />
            </div>
          </fieldset>
        );
      })}
      <button type="button" onClick={add} disabled={problems.some(isBlank)} className="btn w-full border border-dashed border-line-strong text-muted hover:bg-canvas hover:text-ink disabled:text-faint" data-add-problem>
        <Plus size={18} />
        افزودن مشکل دیگر
      </button>
    </div>
  );
}
