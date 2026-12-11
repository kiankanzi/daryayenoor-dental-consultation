"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { BookOpen, History } from "lucide-react";
import { VIEWS, ageOf, defaultDentition, dentitionOptions } from "@/components/chart-options";
import ToothChart, { ChartHistory, ChartLegend, type ChartView } from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { useSession } from "@/components/SessionProvider";
import { PageHeader, Switch } from "@/components/ui";
import { getToothMarks } from "@/lib/api";
import type { ChartDentition } from "@/lib/teeth";
import { SAMPLE_MARKS, type ToothMark } from "@/lib/tooth-states";

export default function ChartPage() {
  const { user } = useSession();
  const [marks, setMarks] = useState<ToothMark[]>([]);
  const [view, setView] = useState<ChartView>("occlusal");
  const [dentition, setDentition] = useState<ChartDentition>(() => defaultDentition(user));
  const [sample, setSample] = useState(false);
  const [below, setBelow] = useState<"legend" | "history" | null>(null);

  useEffect(() => {
    if (!user) return;
    getToothMarks(user.id)
      .then(setMarks)
      .catch(() => {});
  }, [user]);

  if (!user) return null;
  const empty = !sample && marks.length === 0;
  const toggle = (what: "legend" | "history") => setBelow((v) => (v === what ? null : what));

  return (
    <>
      <PageHeader title="نمودار دندان‌ها">
        {!sample && <Segmented label="نوع دندان‌ها" options={dentitionOptions(ageOf(user))} value={dentition} onChange={setDentition} />}
        <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
      </PageHeader>

      <section className="card p-5 sm:p-8" style={{ "--i": 1 } as CSSProperties}>
        <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <p key={sample ? "s" : "e"} className={`fade rounded-full px-3.5 py-1.5 text-sm font-semibold ${sample ? "bg-note text-note-ink" : "bg-brand-50 text-brand-700"}`}>
            {sample ? "نمونهٔ ساختگی؛ به پروندهٔ شما مربوط نیست" : empty ? "هنوز اطلاعاتی ثبت نشده است؛ در انتظار ثبت اطلاعات جدید" : "آخرین وضعیت ثبت‌شده"}
          </p>
          <div className="mr-auto flex flex-wrap items-center gap-x-4 gap-y-2">
            <Switch checked={sample} onChange={setSample} label="نمایش نمونه" />
            {!sample && marks.length > 0 && (
              <button type="button" onClick={() => toggle("history")} aria-expanded={below === "history"} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold transition-colors ${below === "history" ? "bg-brand-50 text-brand-700" : "text-muted hover:text-ink"}`}>
                <History size={17} />
                تاریخچه
              </button>
            )}
            <button type="button" onClick={() => toggle("legend")} aria-expanded={below === "legend"} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold transition-colors ${below === "legend" ? "bg-brand-50 text-brand-700" : "text-muted hover:text-ink"}`}>
              <BookOpen size={17} />
              راهنما
            </button>
          </div>
        </div>

        {/* the sample records describe an adult mouth, so the sample is always shown on permanent teeth */}
        <ToothChart marks={sample ? SAMPLE_MARKS : marks} dentition={sample ? "permanent" : dentition} age={ageOf(user)} view={view} />

        {below === "legend" && (
          <div className="mt-8 border-t border-line pt-6">
            <ChartLegend />
          </div>
        )}
        {below === "history" && !sample && (
          <div className="mt-8 border-t border-line pt-6">
            <h2 className="mb-4 text-sm font-bold">تاریخچهٔ نمودار، از تازه‌ترین</h2>
            <ChartHistory marks={marks} />
          </div>
        )}
      </section>
    </>
  );
}
