"use client";

import { useMemo, useState } from "react";
import { VIEWS, defaultDentition, dentitionOptions, ageOf, useChartView } from "@/components/chart-options";
import ToothChart from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { AREAS, areaTeeth, isArea, type ChartDentition } from "@/lib/teeth";
import { Where } from "@/components/Teeth";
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
  const where = teeth.length > 0 || areas.some(isArea);

  return (
    <div className="rounded-xl border border-line bg-white p-4" data-location>
      {withAreas && <div className="mb-4 space-y-2.5 border-b border-line pb-4">
        {GROUPS.map(([group, label]) => (
          <div key={group} className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="w-full text-sm text-faint sm:w-28">{label}</span>
            {AREAS.filter((a) => (group === "mouth" ? a.group === "mouth" || a.group === "jaw" : a.group === group)).map((a) => {
              const on = areas.includes(a.id);
              return (
                <button key={a.id} type="button" aria-pressed={on} data-area={a.id} onClick={() => onChange({ teeth, areas: toggle(areas, a.id) })} className="chip">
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
      <p className={`mt-3 flex min-h-9 items-center justify-center text-center text-sm ${where ? "text-ink" : "text-faint"}`} aria-live="polite" data-where>
        {where ? <Where teeth={teeth} areas={areas} /> : hint}
      </p>
      {(teeth.length > 0 || areas.length > 0) && (
        <button type="button" onClick={() => onChange({ teeth: [], areas: [] })} className="mx-auto mt-1 block text-sm text-muted underline underline-offset-4 hover:text-danger">
          پاک کردن انتخاب
        </button>
      )}
    </div>
  );
}
