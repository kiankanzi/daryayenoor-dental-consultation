"use client";

import { useEffect, useState } from "react";
import { ClipboardList, Lock, PhoneCall, RotateCcw, Sparkles, Stethoscope } from "lucide-react";
import ToothChart from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { VIEWS, useChartView } from "@/components/chart-options";
import { LOCKED_NOTICE } from "@/lib/case-meta";
import { toFa } from "@/lib/format";
import { areaTeeth } from "@/lib/teeth";
import type { Layer, ToothMark } from "@/lib/tooth-states";

// A short made-up story played on the tooth chart for a patient who is still waiting for the call:
// what the clinic will record there, step by step. None of it is the patient's own data.

const mark = (id: string, fdi: number, state: string, layer: Layer, extra: Partial<ToothMark> = {}): ToothMark => ({ id, source: id, fdi, state, layer, date: "", by: "", ...extra });
const area = (id: string, a: "s5", state: string, layer: Layer) => areaTeeth(a).map((t) => mark(`${id}-${t.fdi}`, t.fdi, state, layer, { source: id, area: a }));

const STEPS: { title: string; text: string; icon: typeof PhoneCall; marks: ToothMark[]; lit: number[] }[] = [
  {
    title: "اکانت منیجر مشکل شما را ثبت می‌کند",
    text: "در تماس تلفنی می‌گویید کجا درد دارید؛ همان دندان یا ناحیه روی نمودار شما مشخص می‌شود.",
    icon: PhoneCall,
    marks: [mark("d1", 46, "complaint", "reported"), ...area("d2", "s5", "complaint", "reported")],
    lit: [46],
  },
  {
    title: "پزشک تشخیص خود را ثبت می‌کند",
    text: "پس از مشاورهٔ تصویری، یافته‌های پزشک روی دندان‌ها نمایش داده می‌شود.",
    icon: Stethoscope,
    marks: [mark("d3", 46, "caries", "existing", { surfaces: ["occlusal", "distal"] }), mark("d4", 36, "missing", "existing"), ...area("d5", "s5", "recession", "existing")],
    lit: [46, 36],
  },
  {
    title: "طرح درمان برای شما فرستاده می‌شود",
    text: "درمان‌های پیشنهادی و هزینهٔ تقریبی هر کدام را می‌بینید.",
    icon: ClipboardList,
    marks: [mark("d3", 46, "caries", "existing", { surfaces: ["occlusal", "distal"] }), mark("d4", 36, "missing", "existing"), ...area("d5", "s5", "recession", "existing"), mark("d6", 46, "filling_composite", "proposed", { surfaces: ["occlusal", "distal"] }), mark("d7", 36, "implant", "proposed")],
    lit: [46, 36],
  },
  {
    title: "هر درمان پس از انجام ثبت می‌شود",
    text: "نمودار، تاریخچهٔ کامل دهان و دندان شما را نگه می‌دارد.",
    icon: Sparkles,
    marks: [mark("d4", 36, "missing", "existing"), mark("d8", 46, "filling_composite", "completed", { surfaces: ["occlusal", "distal"] }), mark("d9", 36, "implant", "completed")],
    lit: [],
  },
];
const STEP_MS = 3400;

export default function ChartDemo() {
  // counts through the steps and stops one past the last: the chart then greys out
  const [step, setStep] = useState(0);
  const done = step >= STEPS.length;
  useEffect(() => {
    if (done) return;
    const t = window.setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => window.clearTimeout(t);
  }, [step, done]);
  const current = STEPS[Math.min(step, STEPS.length - 1)];
  const Icon = current.icon;
  const [view, setView] = useChartView();

  return (
    <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]" data-chart-demo data-done={done || undefined}>
      <div className="relative">
        <div className="mb-3 flex justify-center">
          <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
        </div>
        <div className={`mx-auto transition-[filter,opacity] duration-700 ${view === "occlusal" ? "max-w-[400px]" : ""} ${done ? "opacity-35 grayscale" : ""}`} aria-hidden="true">
          <ToothChart marks={done ? [] : current.marks} dentition="permanent" view={view} still lit={done ? [] : current.lit} />
        </div>
        {done && (
          <div className="fade absolute inset-0 grid place-items-center p-4">
            <div className="max-w-xs rounded-2xl border border-line bg-white/95 p-5 text-center shadow-(--shadow-lift) backdrop-blur">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand-600">
                <Lock size={20} />
              </span>
              <p className="mt-3 font-bold leading-8" data-locked-notice>
                {LOCKED_NOTICE}
              </p>
              <button type="button" onClick={() => setStep(0)} className="btn btn-quiet mx-auto mt-2 !py-2 text-sm">
                <RotateCcw size={15} />
                نمایش دوباره
              </button>
            </div>
          </div>
        )}
      </div>

      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-note px-3 py-1 text-xs font-semibold text-note-ink">نمونهٔ نمایشی؛ اطلاعات شما نیست</p>
        <div key={done ? "done" : step} className="caption-in mt-3 min-h-32" aria-live="polite">
          {done ? (
            <>
              <h3 className="text-lg font-extrabold leading-8">نمودار دندان شما اینجا ساخته می‌شود</h3>
              <p className="mt-1 text-sm leading-7 text-muted">پس از تماس اکانت منیجر، مشکل شما، تشخیص پزشک و درمان‌ها روی همین نمودار ثبت می‌شود و تاریخچهٔ آن برای شما می‌ماند.</p>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 text-sm font-semibold text-brand-700">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-white">
                  <Icon size={16} />
                </span>
                گام {toFa(step + 1)} از {toFa(STEPS.length)}
              </p>
              <h3 className="mt-2 text-lg font-extrabold leading-8">{current.title}</h3>
              <p className="mt-1 text-sm leading-7 text-muted">{current.text}</p>
            </>
          )}
        </div>
        <ol className="mt-4 flex gap-1.5" aria-hidden="true">
          {STEPS.map((s, i) => (
            <li key={s.title} className="h-1.5 flex-1 overflow-hidden rounded-full bg-brand-100">
              <span className={`block h-full rounded-full bg-brand-600 ${i < step ? "w-full" : i === step ? "demo-bar" : "w-0"}`} style={i === step ? { animationDuration: `${STEP_MS}ms` } : undefined} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
