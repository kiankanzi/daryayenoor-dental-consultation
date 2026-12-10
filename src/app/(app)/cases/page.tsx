"use client";

import { useState, type CSSProperties } from "react";
import { CalendarClock, ClipboardList, FolderOpen, MessageCircle } from "lucide-react";
import Segmented from "@/components/Segmented";
import { EmptyState, PageHeader } from "@/components/ui";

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
  const [tab, setTab] = useState<Tab>("cases");
  return (
    <>
      <PageHeader title="پرونده‌ها" text="پرونده‌ها، نوبت‌ها، طرح‌های درمان و گفت‌وگو با پزشک." />
      <section className="card p-4 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
        <Segmented label="بخش‌های پرونده" options={TABS} value={tab} onChange={setTab} className="sm:inline-grid sm:min-w-[28rem]" />
        <EmptyState key={tab} {...EMPTY[tab]} />
      </section>
    </>
  );
}
