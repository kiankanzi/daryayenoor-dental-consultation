"use client";

import { Suspense, useCallback, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarClock, ClipboardList, FolderOpen, History, Wallet } from "lucide-react";
import ActivityList from "@/components/admin/ActivityList";
import { AppointmentList } from "@/components/appointments";
import { usePolling } from "@/components/chat/useUnread";
import Segmented from "@/components/Segmented";
import { PlanView } from "@/components/plan";
import { CaseCard, PaymentList } from "@/components/records";
import { ReferralList } from "@/components/referrals";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { getToothMarks, listAppointments, listCases, listDoctors, listPayments, listPlans, listReferrals, listTimeline, referralStatus, type Activity, type Appointment, type Case, type Payment, type Referral, type TreatmentPlan, type User } from "@/lib/api";
import type { ToothMark } from "@/lib/tooth-states";

const TABS = [
  ["cases", "پرونده‌ها"],
  ["appointments", "نوبت‌ها"],
  ["plans", "طرح درمان"],
  ["payments", "پرداخت‌ها"],
  ["history", "تاریخچه"],
] as const;
type Tab = (typeof TABS)[number][0];

const EMPTY = {
  cases: { icon: FolderOpen, title: "هنوز پرونده‌ای ندارید", text: "مشاور پس از تماس، مشکل شما را ثبت می‌کند و اولین پرونده را باز می‌کند. هر مشکل، پروندهٔ جداگانه با پزشکان و نوبت‌های خودش دارد." },
  appointments: { icon: CalendarClock, title: "نوبتی ثبت نشده است", text: "زمان تماس صوتی یا تصویری با دندانپزشک، پس از رزرو توسط مشاور اینجا نمایش داده می‌شود." },
  plans: { icon: ClipboardList, title: "طرح درمانی صادر نشده است", text: "دندانپزشک پس از مشاوره، درمان‌های پیشنهادی و هزینهٔ تقریبی هر کدام را به تومان ثبت می‌کند." },
  payments: { icon: Wallet, title: "پرداختی ثبت نشده است", text: "هر پرداختی که به کلینیک انجام دهید، مشاور یا مدیر کلینیک اینجا ثبت می‌کند." },
  history: { icon: History, title: "هنوز رویدادی ثبت نشده است", text: "هر کاری که شما، مشاور یا پزشک در پروندهٔ شما انجام دهید، به ترتیب زمان اینجا دیده می‌شود." },
} as const;

interface Data {
  cases: Case[];
  appointments: Appointment[];
  doctors: User[];
  plans: TreatmentPlan[];
  referrals: Referral[];
  marks: ToothMark[];
  payments: Payment[];
  timeline: Activity[];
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
    Promise.all([listCases(user.id), listAppointments(user.id), listDoctors(), listPlans(user.id), listReferrals(user.id), getToothMarks(user.id), listPayments(user.id), listTimeline(user.id)])
      // a withdrawn referral is of no interest to the patient
      .then(([cases, appointments, doctors, plans, referrals, marks, payments, timeline]) => setData({ cases, appointments, doctors, plans, marks, payments, timeline, referrals: referrals.filter((x) => referralStatus(x) !== "cancelled") }))
      .catch(() => {});
  }, [user]);
  // the consultant and the doctors work on the file while the patient is looking: the page keeps up
  usePolling(load, 10);

  if (!data) return <PageHeader title="پرونده‌ها" text="پرونده‌ها، نوبت‌ها، طرح‌های درمان و پرداخت‌های شما." />;
  const { cases, appointments, doctors, plans, referrals, marks, payments, timeline } = data;
  const count = { cases: cases.length, appointments: appointments.length, plans: plans.length, payments: payments.length, history: timeline.length }[tab];

  return (
    <>
      <PageHeader title="پرونده‌ها" text="پرونده‌ها، نوبت‌ها، طرح‌های درمان و پرداخت‌های شما." />
      <section className="card p-4 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
        <Segmented label="بخش‌های پرونده" options={TABS} value={tab} onChange={setTab} className="sm:inline-grid sm:min-w-[34rem]" />
        {count === 0 ? (
          <EmptyState key={tab} {...EMPTY[tab]} />
        ) : tab === "cases" ? (
          <div key="cases" className="fade mt-5 space-y-4">
            {cases.map((c) => (
              <div key={c.id}>
                <CaseCard c={c} appointments={appointments} doctors={doctors} plans={plans} />
                {referrals.some((r) => r.caseId === c.id) && (
                  <div className="mx-2 mt-3">
                    <p className="mb-2 text-sm font-semibold text-muted">پیشنهاد پزشک برای افزودن همکار به پروندهٔ شما</p>
                    <ReferralList referrals={referrals.filter((r) => r.caseId === c.id)} doctors={doctors} />
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : tab === "plans" ? (
          <div key="plans" className="fade mt-6 space-y-10">
            {plans.map((p) => (
              <PlanView key={p.id} plan={p} c={cases.find((c) => c.id === p.caseId)} doctors={doctors} marks={marks} />
            ))}
            <p className="rounded-2xl bg-note px-4 py-3 text-sm leading-7 text-note-ink">هزینه‌ها تقریبی است و پس از معاینهٔ حضوری قطعی می‌شود. برای هماهنگی درمان با مشاور خود در تماس باشید.</p>
          </div>
        ) : tab === "payments" ? (
          <div key="payments" className="fade mt-3">
            <PaymentList payments={payments} />
            <p className="mt-4 text-xs leading-6 text-muted">پرداخت‌ها را کلینیک ثبت می‌کند. اگر پرداختی انجام داده‌اید که اینجا نیست، به مشاور خود پیام دهید.</p>
          </div>
        ) : tab === "history" ? (
          <div key="history" className="fade mt-3">
            <ActivityList items={timeline} own />
          </div>
        ) : (
          <div key="appointments" className="fade mt-3">
            <AppointmentList appointments={[...appointments].reverse()} doctors={doctors} cases={cases} onChange={load} />
            <p className="mt-3 text-xs leading-6 text-muted">تا پیش از زمان نوبت می‌توانید آن را به زمان دیگری منتقل یا لغو کنید. ساعت‌ها به وقت تهران است.</p>
          </div>
        )}
      </section>
    </>
  );
}
