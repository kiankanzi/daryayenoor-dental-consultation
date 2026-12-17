"use client";

import { useCallback, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { AppointmentList, useNow } from "@/components/appointments";
import Invitations from "@/components/doctor/Invitations";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, Figures } from "@/components/ui";
import { useLive } from "@/components/chat/useUnread";
import { appointmentPhase, displayName, listCases, listDoctorAppointments, listDoctorPatients, listInvitations, referralStatus, upcoming, type Appointment, type Case, type Invitation, type User } from "@/lib/api";
import { toFa } from "@/lib/format";
import { Loading } from "@/components/Loading";

export default function DoctorHomePage() {
  const { user } = useSession();
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [patients, setPatients] = useState<User[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);

  const load = useCallback(async () => {
    const [a, p, i] = await Promise.all([listDoctorAppointments(), listDoctorPatients(), listInvitations()]);
    setCases((await Promise.all(p.map((x) => listCases(x.id)))).flat());
    setPatients(p);
    setInvitations(i);
    setAppointments(a);
  }, []);
  // a booking, a move or a cancellation made on another device shows up by itself
  useLive(load);

  const now = useNow();
  if (!user || appointments === null) return <Loading />;
  const next = upcoming(appointments);
  const unrecorded = appointments.filter((a) => appointmentPhase(a, now) === "held");
  const toAnswer = invitations.filter((i) => referralStatus(i.referral) === "waiting");
  const figures = [
    ["/doctor/patients", "بیماران در جریان", toFa(patients.length)],
    ["/doctor/appointments", "نوبت‌های پیش رو", toFa(next.length)],
    ["/doctor#invitations", "ارجاع در انتظار پاسخ شما", toFa(toAnswer.length)],
  ] as const;
  // the first thing that needs the doctor, said plainly
  const headline = unrecorded.length
    ? `نتیجهٔ ${toFa(unrecorded.length)} تماس هنوز ثبت نشده است`
    : toAnswer.length
      ? `${toFa(toAnswer.length)} ارجاع در انتظار پاسخ شماست`
      : next.length
        ? `${toFa(next.length)} نوبت مشاوره در پیش دارید`
        : "نوبتی در پیش ندارید";

  return (
    <>
      <header>
        <p className="eyebrow">
          {displayName(user)}
          {user.specialty && `، ${user.specialty}`}
        </p>
        <h1 className="mt-1 text-[1.625rem] font-semibold sm:text-[1.875rem]">{headline}</h1>
      </header>

      <Figures items={figures} className="grid-cols-3" />

      {invitations.length > 0 && (
        <section id="invitations" className="card scroll-mt-24 p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-semibold">ارجاع‌های همکاران</h2>
          <p className="mb-4 mt-1 text-sm text-muted">همکاران شما دربارهٔ این مشاوره‌ها نظر شما را خواسته‌اند. در هر یک از این مشاوره‌ها پزشک مشاور هستید و پرونده و تاریخچهٔ بیمار در دسترس شماست.</p>
          <Invitations invitations={invitations} onChange={load} />
        </section>
      )}

      {unrecorded.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-semibold">در انتظار ثبت نتیجه</h2>
          <p className="mt-1 text-sm text-muted">این تماس‌ها برگزار شده است. خلاصهٔ مشاوره را برای بیمار ثبت کنید.</p>
          <AppointmentList appointments={unrecorded} patients={patients} cases={cases} patientHref={(id) => `/doctor/patient?id=${id}`} onChange={load} />
        </section>
      )}

      <section className="card p-5 sm:p-7" style={{ "--i": 3 } as CSSProperties}>
        <h2 className="text-lg font-semibold">نوبت‌های پیش رو</h2>
        {next.length === 0 ? <EmptyState compact icon={CalendarClock} title="نوبتی در پیش نیست" text="اکانت منیجرهای کلینیک از ساعات کاری شما برای بیماران نوبت رزرو می‌کنند." /> : <AppointmentList appointments={next.slice(0, 6)} patients={patients} cases={cases} patientHref={(id) => `/doctor/patient?id=${id}`} onChange={load} />}
        {next.length > 6 && (
          <Link href="/doctor/appointments" className="mt-2 inline-block text-sm font-medium text-ink underline underline-offset-4">
            همهٔ نوبت‌ها
          </Link>
        )}
      </section>
    </>
  );
}
