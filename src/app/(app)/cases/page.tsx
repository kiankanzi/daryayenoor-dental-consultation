"use client";

import { Suspense, useCallback, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarClock, ChevronLeft, ClipboardList, FolderOpen, History, Star, Wallet } from "lucide-react";
import ActivityList from "@/components/admin/ActivityList";
import { AppointmentList } from "@/components/appointments";
import { usePolling } from "@/components/chat/useUnread";
import Tabs from "@/components/Tabs";
import { PlanView } from "@/components/plan";
import { CaseCard, PaymentList } from "@/components/records";
import { ReferralList } from "@/components/referrals";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { listAppointments, listCases, listDoctors, listPayments, listPlans, listReferrals, listSurveys, listTimeline, type Activity, type Appointment, type Case, type Payment, type Referral, type SurveyView, type TreatmentPlan, type User } from "@/lib/api";
import { Stars } from "@/components/survey";
import Link from "next/link";
import { LoadingList } from "@/components/Loading";

const TABS = [
  ["cases", "مشاوره‌ها"],
  ["appointments", "نوبت‌ها"],
  ["plans", "طرح درمان"],
  ["payments", "پرداخت‌ها"],
  ["history", "رویدادها"],
] as const;
type Tab = (typeof TABS)[number][0];

const EMPTY = {
  cases: { icon: FolderOpen, title: "هنوز مشاوره‌ای ندارید", text: "اکانت منیجر مشکلات شما را ثبت می‌کند و اولین مشاوره را ثبت می‌کند. هر مشاوره پزشک، نوبت‌ها و طرح درمان خودش را دارد." },
  appointments: { icon: CalendarClock, title: "نوبتی ثبت نشده است", text: "زمان تماس صوتی یا تصویری با دندانپزشک، پس از رزرو توسط اکانت منیجر اینجا نمایش داده می‌شود." },
  plans: { icon: ClipboardList, title: "طرح درمانی صادر نشده است", text: "دندانپزشک پس از مشاوره، درمان‌های پیشنهادی و هزینهٔ تقریبی هر کدام را به تومان ثبت می‌کند." },
  payments: { icon: Wallet, title: "پرداختی ثبت نشده است", text: "هر پرداختی که به کلینیک انجام دهید، اکانت منیجر یا مدیر کلینیک اینجا ثبت می‌کند." },
  history: { icon: History, title: "هنوز رویدادی ثبت نشده است", text: "هر کاری که شما، اکانت منیجر یا پزشک در پروندهٔ شما انجام دهید، به ترتیب زمان اینجا دیده می‌شود." },
} as const;

interface Data {
  cases: Case[];
  appointments: Appointment[];
  doctors: User[];
  plans: TreatmentPlan[];
  referrals: Referral[];
  payments: Payment[];
  timeline: Activity[];
  surveys: SurveyView[];
}

export default function CasesPage() {
  // the open section can be named in the address (?tab=…), which is only known in the browser
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}

function Inner() {
  const { user } = useSession();
  const asked = useSearchParams().get("tab");
  const [tab, setTab] = useState<Tab>(TABS.some(([id]) => id === asked) ? (asked as Tab) : "cases");
  const [data, setData] = useState<Data | null>(null);

  const load = useCallback(() => {
    if (!user) return;
    Promise.all([listCases(user.id), listAppointments(user.id), listDoctors(), listPlans(user.id), listReferrals(user.id), listPayments(user.id), listTimeline(user.id), listSurveys()])
      .then(([cases, appointments, doctors, plans, referrals, payments, timeline, surveys]) => setData({ cases, appointments, doctors, plans, payments, timeline, referrals, surveys }))
      .catch(() => {});
  }, [user]);
  // the account manager and the doctors work on the file while the patient is looking: the page keeps up
  usePolling(load, 10);

  if (!data)
    return (
      <>
        <PageHeader title="تاریخچه" text="مشاوره‌ها، نوبت‌ها، طرح‌های درمان و پرداخت‌های شما." />
        <LoadingList />
      </>
    );
  const { cases, appointments, doctors, plans, referrals, payments, timeline } = data;
  const count = { cases: cases.length, appointments: appointments.length, plans: plans.length, payments: payments.length, history: timeline.length }[tab];

  return (
    <>
      <PageHeader title="تاریخچه" text="مشاوره‌ها، نوبت‌ها، طرح‌های درمان و پرداخت‌های شما." />
      <section style={{ "--i": 1 } as CSSProperties}>
        <h2 className="sr-only">{TABS.find(([k]) => k === tab)?.[1]}</h2>
        <Tabs label="بخش‌های تاریخچه" options={TABS} value={tab} onChange={setTab} />
        {count === 0 ? (
          <div className="card mt-6">
            <EmptyState key={tab} {...EMPTY[tab]} />
          </div>
        ) : tab === "cases" ? (
          <div key="cases" className="fade mt-6 space-y-4">
            {cases.map((c) => (
              <div key={c.id}>
                <CaseCard c={c} appointments={appointments} doctors={doctors} plans={plans} />
                <SurveyLine survey={data.surveys.find((s) => s.caseId === c.id)} />
                {referrals.some((r) => r.caseId === c.id) && (
                  <div className="mt-3 ps-5">
                    <p className="mb-2 text-sm text-muted">نظرخواهی پزشک شما از پزشک مشاور</p>
                    <ReferralList referrals={referrals.filter((r) => r.caseId === c.id)} doctors={doctors} />
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : tab === "plans" ? (
          <div key="plans" className="fade mt-6 space-y-6">
            {plans.map((p) => (
              <div key={p.id} className="card p-5 sm:p-7">
                <PlanView plan={p} c={cases.find((c) => c.id === p.caseId)} doctors={doctors} />
              </div>
            ))}
            <p className="rounded-xl bg-note px-4 py-3 text-[0.9375rem] leading-7 text-note-ink">هزینه‌ها تقریبی است و پس از معاینهٔ حضوری قطعی می‌شود. برای هماهنگی درمان با اکانت منیجر خود در تماس باشید.</p>
          </div>
        ) : tab === "payments" ? (
          <div key="payments" className="fade mt-6">
            <div className="card px-5 sm:px-6">
              <PaymentList payments={payments} />
            </div>
            <p className="mt-3 text-sm leading-7 text-faint">پرداخت‌ها را کلینیک ثبت می‌کند. اگر پرداختی انجام داده‌اید که اینجا نیست، به اکانت منیجر خود پیام دهید.</p>
          </div>
        ) : tab === "history" ? (
          <div key="history" className="fade card mt-6 px-5 sm:px-6">
            <ActivityList items={timeline} own />
          </div>
        ) : (
          <div key="appointments" className="fade mt-6">
            <div className="card px-5 sm:px-6">
              <AppointmentList appointments={[...appointments].reverse()} doctors={doctors} cases={cases} onChange={load} />
            </div>
            <p className="mt-3 text-sm leading-7 text-faint">تا پیش از زمان نوبت می‌توانید آن را به زمان دیگری منتقل یا لغو کنید. ساعت‌ها به وقت تهران است.</p>
          </div>
        )}
      </section>
    </>
  );
}

/** Under a finished consultation: its survey, to answer or as answered. */
function SurveyLine({ survey }: { survey: SurveyView | undefined }) {
  if (!survey) return null;
  return (
    <Link href={`/survey?id=${survey.id}`} className="mt-2 flex items-center gap-3 rounded-xl px-5 py-2.5 text-[0.9375rem] transition-colors hover:bg-raised" data-survey-line={survey.answeredAt ? "answered" : "open"}>
      <Star size={17} className="shrink-0 text-gold-600" />
      {survey.answeredAt ? (
        <>
          <span className="text-muted">نظر شما ثبت شد</span>
          <Stars value={survey.overall ?? 0} size={14} label="تجربهٔ کلی" />
        </>
      ) : (
        <span className="font-medium">نظرسنجی این مشاوره منتظر پاسخ شماست</span>
      )}
      <ChevronLeft size={16} className="ms-auto shrink-0 text-faint" />
    </Link>
  );
}
