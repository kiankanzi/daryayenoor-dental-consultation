"use client";

import { useCallback, useState, type CSSProperties } from "react";
import ChartPanel from "@/components/ChartPanel";
import { usePolling } from "@/components/chat/useUnread";
import { useSession } from "@/components/SessionProvider";
import { PageHeader } from "@/components/ui";
import { getToothMarks } from "@/lib/api";
import type { ToothMark } from "@/lib/tooth-states";
import { Loading } from "@/components/Loading";

export default function ChartPage() {
  const { user } = useSession();
  const [marks, setMarks] = useState<ToothMark[] | null>(null);
  const load = useCallback(() => {
    if (!user) return;
    getToothMarks(user.id)
      .then(setMarks)
      .catch(() => {});
  }, [user]);
  // the clinic records things while the patient is looking: the chart keeps up
  usePolling(load, 10);

  if (!user) return <Loading />;
  return (
    <>
      <PageHeader title="نمودار دندان‌ها" text="مشکل شما، تشخیص پزشک و درمان‌ها، به همراه تاریخچهٔ آن‌ها." />
      <section className="card p-5 sm:p-8" style={{ "--i": 1 } as CSSProperties}>
        {!marks && <Loading />}
        {marks && <ChartPanel marks={marks} person={user} withSample emptyText="هنوز اطلاعاتی ثبت نشده است؛ در انتظار ثبت اطلاعات جدید" />}
      </section>
    </>
  );
}
