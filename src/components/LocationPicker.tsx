"use client";

import { useMemo, useState } from "react";
import { VIEWS, defaultDentition, dentitionOptions, ageOf, useChartView } from "@/components/chart-options";
import ToothChart from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { toFa } from "@/lib/format";
import { AREAS, areaTeeth, isArea, whereText, type ChartDentition } from "@/lib/teeth";
import type { ToothMark } from "@/lib/tooth-states";

const GROUPS = [
  ["mouth", "کل دهان و فک‌ها"],
  ["quadrant", "یک‌چهارم دهان"],
  ["segment", "بخش‌ها"],
] as const;

interface Props {
  teeth: number[];
  areas: string[];
  onChange: (next: { teeth: number[]; areas: string[] }) => void;
  person: { birthYear?: number } | null;
  /** what to say while nothing is chosen */
  hint?: string;
  /** offer named areas of the mouth as well as single teeth */
  withAreas?: boolean;
}

/**
 * Where in the mouth something is: single teeth that are pointed at, whole areas that are named, or
 * both. Part of a form; the patient's own chart is drawn from what is saved.
 */
export default function LocationPicker({ teeth, areas, onChange, person, hint = "یک ناحیه را انتخاب کنید یا روی دندان‌ها بزنید. اگر محل مشخص نیست، خالی بگذارید.", withAreas = true }: Props) {
  const [dentition, setDentition] = useState<ChartDentition>(() => defaultDentition(person));
  const options = dentitionOptions(ageOf(person));
  const [view, setView] = useChartView();
  // a chosen area is shown on the small chart as a wash over its teeth
  const wash = useMemo<ToothMark[]>(() => areas.filter(isArea).flatMap((a) => areaTeeth(a).map((t) => ({ id: `${a}-${t.fdi}`, source: a, fdi: t.fdi, area: a, state: "complaint", layer: "reported", date: "", by: "" }))), [areas]);
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const where = whereText(teeth, areas, toFa);

  return (
    <div className="rounded-2xl border border-line p-4" data-location>
      {withAreas && <div className="mb-4 space-y-2.5 border-b border-line pb-4">
        {GROUPS.map(([group, label]) => (
          <div key={group} className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="w-full text-xs font-semibold text-muted sm:w-28">{label}</span>
            {AREAS.filter((a) => (group === "mouth" ? a.group === "mouth" || a.group === "jaw" : a.group === group)).map((a) => {
              const on = areas.includes(a.id);
              return (
                <button key={a.id} type="button" aria-pressed={on} data-area={a.id} onClick={() => onChange({ teeth, areas: toggle(areas, a.id) })} className={`rounded-full border-[1.5px] px-3 py-1 text-sm font-semibold transition-colors ${on ? "border-amber-600 bg-amber-500 text-white" : "border-line text-muted hover:border-brand-300 hover:text-ink"}`}>
                  {a.label.replace("دندان‌های ", "")}
                </button>
              );
            })}
          </div>
        ))}
      </div>}
      <div>
        <div className="mb-2 flex flex-wrap justify-center gap-2">
          {(options.length > 2 || dentition !== "permanent") && <Segmented label="نوع دندان‌ها" options={options} value={dentition} onChange={setDentition} />}
          <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
        </div>
        <div className={view === "occlusal" ? "mx-auto max-w-[340px]" : ""}>
          <ToothChart marks={wash} dentition={dentition} age={ageOf(person)} view={view} picker={{ selected: teeth, onToggle: (fdi) => onChange({ teeth: toggle(teeth, fdi).sort((a, b) => a - b), areas }) }} />
        </div>
      </div>
      <p className={`mt-3 rounded-xl px-3 py-2 text-center text-sm ${where ? "bg-amber-50 font-semibold text-amber-800" : "bg-brand-50/70 text-muted"}`} aria-live="polite" data-where>
        {where || hint}
      </p>
      {(teeth.length > 0 || areas.length > 0) && (
        <button type="button" onClick={() => onChange({ teeth: [], areas: [] })} className="mx-auto mt-2 block text-xs font-semibold text-muted underline underline-offset-4 hover:text-danger">
          پاک کردن انتخاب
        </button>
      )}
    </div>
  );
}
