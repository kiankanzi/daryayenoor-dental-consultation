"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, History, ListChecks } from "lucide-react";
import { VIEWS, ageOf, defaultDentition, dentitionOptions, useChartView } from "@/components/chart-options";
import ToothChart, { ChartHistory, ChartLegend } from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { Switch } from "@/components/ui";
import { formatDateTime, formatJalali } from "@/lib/format";
import type { ChartDentition } from "@/lib/teeth";
import { SAMPLE_MARKS, currentState, marksAt, type ToothMark } from "@/lib/tooth-states";

interface Props {
  /** every record, including those that no longer apply: the timeline needs them */
  marks: ToothMark[];
  person: { birthYear?: number } | null;
  heading?: ReactNode;
  /** offers a made-up example, for a patient whose own chart is still empty */
  withSample?: boolean;
  /** said when nothing has been recorded */
  emptyText?: string;
}

/**
 * A person's tooth chart with everything around it: the choice of view and of teeth, a timeline
 * that redraws the chart as it was on an earlier day, the list of what was recorded and the legend.
 * The chart only shows; what is on it comes from the forms of the account manager and the doctor.
 */
export default function ChartPanel({ marks, person, heading, withSample, emptyText = "هنوز چیزی روی نمودار ثبت نشده است." }: Props) {
  const [view, setView] = useChartView();
  const [dentition, setDentition] = useState<ChartDentition>(() => defaultDentition(person));
  const [sample, setSample] = useState(false);
  const [below, setBelow] = useState<"legend" | "history" | null>(null);
  // every moment at which the chart changed, oldest first
  const moments = useMemo(() => [...new Set(marks.flatMap((m) => [m.date, m.until]).filter((x): x is string => !!x))].sort(), [marks]);
  // the chosen moment itself is remembered, so the chart stays on it while new records arrive
  const [chosen, setChosen] = useState<string | null>(null);
  const position = chosen === null ? -1 : moments.indexOf(chosen);
  const at = position >= 0 && position < moments.length - 1 ? moments[position] : undefined;
  // the mouth as it was at that moment: what had been done replaces what it treated, and what was
  // planned is drawn as outlines
  const shown = useMemo(() => currentState(marksAt(marks, at)), [marks, at]);
  const sampleShown = useMemo(() => currentState(SAMPLE_MARKS), []);
  const toggle = (what: "legend" | "history") => setBelow((v) => (v === what ? null : what));
  const tab = (what: "legend" | "history", label: string, Icon: typeof History) => (
    <button type="button" onClick={() => toggle(what)} aria-expanded={below === what} className="chip">
      <Icon size={16} />
      {label}
    </button>
  );

  return (
    <div data-chart-panel>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        {heading}
        <div className="ms-auto flex flex-wrap items-center gap-x-3 gap-y-2">
          {!sample && <Segmented label="نوع دندان‌ها" options={dentitionOptions(ageOf(person))} value={dentition} onChange={setDentition} />}
          <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p key={sample ? "s" : at ?? "now"} className={`fade flex items-center gap-2 text-sm ${sample ? "text-note-ink" : at ? "font-medium text-ink" : "text-muted"}`} data-chart-status>
          {(sample || at) && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />}
          {sample ? "نمونهٔ ساختگی؛ به پروندهٔ شما مربوط نیست" : marks.length === 0 ? emptyText : at ? `وضعیت در ${formatDateTime(at)}` : "آخرین وضعیت ثبت‌شده"}
        </p>
        <div className="ms-auto flex flex-wrap items-center gap-x-4 gap-y-2">
          {withSample && <Switch checked={sample} onChange={setSample} label="نمایش نمونه" />}
          {!sample && marks.length > 0 && tab("history", "فهرست سوابق", ListChecks)}
          {tab("legend", "راهنما", BookOpen)}
        </div>
      </div>

      {!sample && moments.length > 1 && (
        <div className="mb-6 rounded-xl border border-brand-100 bg-brand-50/60 px-4 pb-3 pt-3.5" data-timeline>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <History size={16} className="shrink-0 text-brand-600" />
            <label htmlFor="chart-timeline" className="font-medium">
              تاریخچهٔ نمودار
            </label>
            <span className="text-muted">نشانگر را بکشید تا نمودار در آن تاریخ را ببینید.</span>
            {at && (
              <button type="button" onClick={() => setChosen(null)} className="ms-auto font-medium text-brand-700 underline-offset-4 hover:underline">
                بازگشت به اکنون
              </button>
            )}
          </div>
          <input
            id="chart-timeline"
            type="range"
            className="timeline mt-2"
            min={0}
            max={moments.length - 1}
            step={1}
            value={at ? position : moments.length - 1}
            style={{ "--fill": `${((at ? position : moments.length - 1) / (moments.length - 1)) * 100}%` } as CSSProperties}
            onChange={(e) => {
              const i = Number(e.target.value);
              setChosen(i >= moments.length - 1 ? null : moments[i]);
            }}
            aria-valuetext={at ? formatDateTime(at) : "اکنون"}
          />
          <div className="flex justify-between text-[0.8125rem] text-muted">
            <span>{formatJalali(moments[0])}</span>
            <span>اکنون</span>
          </div>
        </div>
      )}

      {/* the sample records describe an adult mouth, so the sample is always shown on permanent teeth */}
      <ToothChart marks={sample ? sampleShown : shown} dentition={sample ? "permanent" : dentition} age={ageOf(person)} view={view} />

      {below === "legend" && (
        <div className="mt-8 border-t border-line pt-6">
          <ChartLegend />
        </div>
      )}
      {below === "history" && !sample && (
        <div className="mt-8 border-t border-line pt-6">
          <h3 className="mb-4 text-sm font-semibold">همهٔ سوابق نمودار، از تازه‌ترین</h3>
          <ChartHistory marks={marks} />
        </div>
      )}
    </div>
  );
}
