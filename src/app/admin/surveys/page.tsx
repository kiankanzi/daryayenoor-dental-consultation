"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { MessageSquareQuote, Star } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { LoadingList } from "@/components/Loading";
import { Stars } from "@/components/survey";
import { listSurveys, type SurveyView } from "@/lib/api";
import { formatAgo, toFa } from "@/lib/format";

// What patients said about their finished consultations: the overall picture, each doctor and
// account manager on average, and every answer.

const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
/** One decimal, with the Persian decimal separator: «۴٫۵» */
const one = (n: number) => toFa(n.toFixed(1)).replace(".", "٫");

/** Average stars per person, for the doctors or for the account managers. */
function byPerson(answered: SurveyView[], id: "doctorId" | "consultantId", name: "doctorName" | "consultantName", score: "doctor" | "consultant") {
  const groups = new Map<string, { name: string; scores: number[] }>();
  for (const s of answered) {
    const key = s[id];
    const value = s[score];
    if (!key || value == null) continue;
    const g = groups.get(key) ?? { name: s[name], scores: [] };
    g.scores.push(value);
    groups.set(key, g);
  }
  return [...groups.entries()].map(([key, g]) => ({ key, name: g.name, average: avg(g.scores), count: g.scores.length })).sort((a, b) => b.average - a.average);
}

export default function SurveysPage() {
  const [surveys, setSurveys] = useState<SurveyView[] | null>(null);
  useEffect(() => {
    listSurveys().then(setSurveys).catch(() => setSurveys([]));
  }, []);
  const answered = useMemo(() => (surveys ?? []).filter((s) => s.answeredAt), [surveys]);

  return (
    <>
      <PageHeader title="نظرسنجی" text="پس از پایان هر مشاوره، از بیمار دربارهٔ تجربهٔ کلی، پزشک و اکانت منیجر پرسیده می‌شود. فقط مدیران این نتیجه‌ها را می‌بینند." />
      {!surveys ? (
        <LoadingList />
      ) : surveys.length === 0 ? (
        <section className="card p-5 sm:p-7">
          <EmptyState icon={Star} title="هنوز نظرسنجی‌ای نیست" text="نظرسنجی هر مشاوره وقتی باز می‌شود که مشاوره بسته شود." />
        </section>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4" style={{ "--i": 1 } as CSSProperties} data-survey-summary>
            <Tile label="پاسخ داده‌شده" value={`${toFa(answered.length)} از ${toFa(surveys.length)}`} />
            <Tile label="میانگین تجربهٔ کلی" value={answered.length ? `${one(avg(answered.map((s) => s.overall ?? 0)))} از ۵` : "—"} />
            <Tile label="پیشنهاد به دیگران" value={answered.length ? `${toFa(Math.round((answered.filter((s) => s.recommend).length / answered.length) * 100))}٪` : "—"} />
            <Tile label="در انتظار پاسخ" value={toFa(surveys.length - answered.length)} />
          </section>

          {answered.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2" style={{ "--i": 2 } as CSSProperties}>
              <People title="پزشکان" rows={byPerson(answered, "doctorId", "doctorName", "doctor")} />
              <People title="اکانت منیجرها" rows={byPerson(answered, "consultantId", "consultantName", "consultant")} />
            </div>
          )}

          <section className="card p-5 sm:p-7" style={{ "--i": 3 } as CSSProperties}>
            <h2 className="text-lg font-semibold">پاسخ‌ها</h2>
            {answered.length === 0 ? (
              <EmptyState compact icon={MessageSquareQuote} title="هنوز پاسخی نیامده" text="نظرسنجی‌ها باز شده‌اند و بیماران هنوز پاسخ نداده‌اند." />
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {answered.map((s) => (
                  <li key={s.id} className="py-4" data-survey-row>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link href={`/admin/patient?id=${s.patientId}`} className="font-medium underline-offset-4 hover:underline">
                        {s.patientName}
                      </Link>
                      <span className="text-sm text-muted">مشاورهٔ «{s.caseTitle}»</span>
                      <span className="ms-auto text-[0.8125rem] text-faint">{formatAgo(s.answeredAt!)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                      <span className="inline-flex items-center gap-2">
                        <span className="text-muted">کلی</span>
                        <Stars value={s.overall ?? 0} size={14} label="تجربهٔ کلی" />
                      </span>
                      {s.doctor != null && (
                        <span className="inline-flex items-center gap-2">
                          <span className="text-muted">{s.doctorName}</span>
                          <Stars value={s.doctor} size={14} label="پزشک" />
                        </span>
                      )}
                      {s.consultant != null && (
                        <span className="inline-flex items-center gap-2">
                          <span className="text-muted">{s.consultantName}</span>
                          <Stars value={s.consultant} size={14} label="اکانت منیجر" />
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <span className={`h-1.5 w-1.5 rounded-full ${s.recommend ? "bg-emerald-600" : "bg-danger"}`} aria-hidden="true" />
                        {s.recommend ? "پیشنهاد می‌کند" : "پیشنهاد نمی‌کند"}
                      </span>
                    </div>
                    {s.comment && <p className="mt-3 whitespace-pre-line border-s-2 border-line-strong ps-4 text-sm leading-7">{s.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white p-4 sm:p-5">
      <p className="nums text-xl font-semibold leading-9 sm:text-2xl">{value}</p>
      <p className="mt-0.5 text-[0.8125rem] leading-6 text-muted sm:text-sm">{label}</p>
    </div>
  );
}

function People({ title, rows }: { title: string; rows: { key: string; name: string; average: number; count: number }[] }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">هنوز امتیازی نیست.</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
              <Stars value={r.average} size={14} label={r.name} />
              <span className="w-24 text-end text-muted tabular-nums">
                {one(r.average)} ({toFa(r.count)} نظر)
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
