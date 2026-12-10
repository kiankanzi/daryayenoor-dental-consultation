"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { BookOpen } from "lucide-react";
import ToothChart, { ChartLegend, type ChartView } from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { useSession } from "@/components/SessionProvider";
import { PageHeader, Switch } from "@/components/ui";
import { getToothMarks } from "@/lib/api";
import { ageFromIso } from "@/lib/format";
import type { Dentition } from "@/lib/teeth";
import { SAMPLE_MARKS, type ToothMark } from "@/lib/tooth-states";

const VIEWS = [
  ["occlusal", "نمای بالا"],
  ["frontal", "نمای روبه‌رو"],
] as const;
const DENTITIONS = [
  ["permanent", "دائمی"],
  ["primary", "شیری"],
] as const;

export default function ChartPage() {
  const { user } = useSession();
  const [marks, setMarks] = useState<ToothMark[]>([]);
  const [view, setView] = useState<ChartView>("occlusal");
  const [dentition, setDentition] = useState<Dentition>("permanent");
  const [sample, setSample] = useState(false);
  const [legend, setLegend] = useState(false);

  useEffect(() => {
    if (!user) return;
    getToothMarks(user.id).then(setMarks);
    // children under six still have only their primary teeth
    if (user.birthDate && ageFromIso(user.birthDate) < 6) setDentition("primary");
  }, [user]);

  if (!user) return null;
  // the sample records describe an adult mouth
  const shown = sample ? (dentition === "permanent" ? SAMPLE_MARKS : []) : marks;
  const empty = !sample && marks.length === 0;

  return (
    <>
      <PageHeader title="نمودار دندان‌ها">
        <Segmented label="نوع دندان‌ها" options={DENTITIONS} value={dentition} onChange={setDentition} />
        <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
      </PageHeader>

      <section className="card p-5 sm:p-8" style={{ "--i": 1 } as CSSProperties}>
        <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <p key={sample ? "s" : "e"} className={`fade rounded-full px-3.5 py-1.5 text-sm font-semibold ${sample ? "bg-note text-note-ink" : "bg-brand-50 text-brand-700"}`}>
            {sample ? "نمونهٔ ساختگی؛ به پروندهٔ شما مربوط نیست" : empty ? "هنوز اطلاعاتی ثبت نشده است؛ در انتظار ثبت اطلاعات جدید" : "آخرین وضعیت ثبت‌شده"}
          </p>
          <div className="mr-auto flex items-center gap-5">
            <Switch checked={sample} onChange={setSample} label="نمایش نمونه" />
            <button type="button" onClick={() => setLegend((v) => !v)} aria-expanded={legend} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold transition-colors ${legend ? "bg-brand-50 text-brand-700" : "text-muted hover:text-ink"}`}>
              <BookOpen size={17} />
              راهنما
            </button>
          </div>
        </div>

        <ToothChart marks={shown} dentition={dentition} view={view} />

        {legend && (
          <div className="mt-8 border-t border-line pt-6">
            <ChartLegend />
          </div>
        )}
      </section>
    </>
  );
}
