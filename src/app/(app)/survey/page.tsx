"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, HeartHandshake } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { Loading } from "@/components/Loading";
import { SurveyAnswer, SurveyForm } from "@/components/survey";
import { listSurveys, type SurveyView } from "@/lib/api";
import { formatJalali } from "@/lib/format";

// The survey of one finished consultation (?id=…), or the latest one waiting for an answer.

export default function SurveyPage() {
  return (
    <Suspense fallback={null}>
      <Survey />
    </Suspense>
  );
}

function Survey() {
  const id = useSearchParams().get("id");
  const [surveys, setSurveys] = useState<SurveyView[] | null>(null);
  const [thanks, setThanks] = useState(false);
  useEffect(() => {
    listSurveys().then(setSurveys).catch(() => setSurveys([]));
  }, []);
  if (!surveys) return <Loading />;
  const survey = surveys.find((s) => s.id === id) ?? surveys.find((s) => !s.answeredAt) ?? surveys[0];

  return (
    <>
      <Link href="/cases" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowRight size={16} />
        تاریخچه
      </Link>
      {!survey ? (
        <>
          <PageHeader title="نظرسنجی" />
          <section className="card p-5 sm:p-7">
            <EmptyState icon={HeartHandshake} title="نظرسنجی‌ای در کار نیست" text="پس از پایان هر مشاوره، نظرسنجی کوتاه آن اینجا باز می‌شود." />
          </section>
        </>
      ) : (
        <>
          <PageHeader title={`نظرسنجی مشاورهٔ «${survey.caseTitle}»`} text={survey.answeredAt ? `پاسخ شما در ${formatJalali(survey.answeredAt)} ثبت شد.` : "چند پرسش کوتاه؛ کمتر از یک دقیقه وقت می‌گیرد و به بهتر شدن خدمات کلینیک کمک می‌کند."} />
          <section className="card p-5 sm:p-7" data-survey={survey.id}>
            {thanks && (
              <p role="status" className="mb-5 flex items-center gap-2 font-medium">
                <Check size={18} className="shrink-0 text-emerald-600" aria-hidden="true" />
                سپاسگزاریم؛ نظر شما ثبت شد.
              </p>
            )}
            {survey.answeredAt ? (
              <SurveyAnswer survey={survey} />
            ) : (
              <SurveyForm
                survey={survey}
                onDone={(answered) => {
                  setSurveys(surveys.map((s) => (s.id === answered.id ? answered : s)));
                  setThanks(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}
          </section>
        </>
      )}
    </>
  );
}
