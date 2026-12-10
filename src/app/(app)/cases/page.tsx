"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { CalendarClock, ClipboardList, FolderOpen, MessageCircle } from "lucide-react";
import Segmented from "@/components/Segmented";
import { AppointmentList, CaseCard } from "@/components/records";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { cancelAppointment, listAppointments, listCases, listDoctors, type Appointment, type Case, type User } from "@/lib/api";

const TABS = [
  ["cases", "پرونده‌ها"],
  ["appointments", "نوبت‌ها"],
  ["plans", "طرح درمان"],
  ["chat", "گفت‌وگوها"],
] as const;
type Tab = (typeof TABS)[number][0];

const EMPTY = {
  cases: { icon: FolderOpen, title: "هنوز پرونده‌ای ندارید", text: "مشاور پس از تماس، مشکل شما را ثبت می‌کند و اولین پرونده را باز می‌کند. هر مشکل، پروندهٔ جداگانه با پزشکان و نوبت‌های خودش دارد." },
  appointments: { icon: CalendarClock, title: "نوبتی ثبت نشده است", text: "زمان تماس صوتی یا تصویری با دندانپزشک، پس از رزرو توسط مشاور اینجا نمایش داده می‌شود." },
  plans: { icon: ClipboardList, title: "طرح درمانی صادر نشده است", text: "دندانپزشک پس از مشاوره، درمان‌های پیشنهادی و هزینهٔ تقریبی هر کدام را به تومان ثبت می‌کند." },
  chat: { icon: MessageCircle, title: "گفت‌وگویی آغاز نشده است", text: "پس از رزرو نوبت، گفت‌وگوی مستقیم با دندانپزشک شما باز می‌شود و همیشه در دسترس می‌ماند." },
} as const;

export default function CasesPage() {
  const { user } = useSession();
  const [tab, setTab] = useState<Tab>("cases");
  const [cases, setCases] = useState<Case[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<User[]>([]);

  const load = useCallback(async () => {
    if (!user) return;
    const [c, a, d] = await Promise.all([listCases(user.id), listAppointments(user.id), listDoctors()]);
    setCases(c);
    setAppointments(a);
    setDoctors(d);
  }, [user]);
  useEffect(() => {
    load();
  }, [load]);

  async function cancel(a: Appointment) {
    if (!window.confirm("این نوبت لغو می‌شود. ادامه می‌دهید؟")) return;
    await cancelAppointment(a.id);
    load();
  }

  const hasContent = (tab === "cases" && cases.length > 0) || (tab === "appointments" && appointments.length > 0);

  return (
    <>
      <PageHeader title="پرونده‌ها" text="پرونده‌ها، نوبت‌ها، طرح‌های درمان و گفت‌وگو با پزشک." />
      <section className="card p-4 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
        <Segmented label="بخش‌های پرونده" options={TABS} value={tab} onChange={setTab} className="sm:inline-grid sm:min-w-[28rem]" />
        {!hasContent ? (
          <EmptyState key={tab} {...EMPTY[tab]} />
        ) : tab === "cases" ? (
          <div key="cases" className="fade mt-5 space-y-4">
            {cases.map((c) => (
              <CaseCard key={c.id} c={c} appointments={appointments} doctors={doctors} />
            ))}
          </div>
        ) : (
          <div key="appointments" className="fade mt-3">
            <AppointmentList appointments={[...appointments].reverse()} doctors={doctors} cases={cases} onCancel={cancel} />
          </div>
        )}
      </section>
    </>
  );
}
