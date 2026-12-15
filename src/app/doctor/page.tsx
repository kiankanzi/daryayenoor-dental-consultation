"use client";

import { useCallback, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock, Forward, UsersRound } from "lucide-react";
import { AppointmentList, useNow } from "@/components/appointments";
import Invitations from "@/components/doctor/Invitations";
import { useSession } from "@/components/SessionProvider";
import { EmptyState } from "@/components/ui";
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
  const tiles = [
    ["/doctor/patients", "بیماران در جریان", patients.length, UsersRound],
    ["/doctor/appointments", "نوبت‌های پیش رو", next.length, CalendarClock],
    ["/doctor#invitations", "ارجاع در انتظار پاسخ شما", toAnswer.length, Forward],
  ] as const;

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">سلام {displayName(user)}</h1>
        <p className="mt-1 text-muted">{user.specialty}</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-3" style={{ "--i": 1 } as CSSProperties}>
        {tiles.map(([href, label, count, Icon]) => (
          <Link key={label} href={href} className="card flex items-center gap-4 p-5 transition-[transform,box-shadow,border-color] duration-300 ease-(--ease-out) hover:-translate-y-1 hover:border-brand-200 hover:shadow-(--shadow-lift)">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <Icon size={22} />
            </span>
            <span>
              <span className="block text-2xl font-extrabold tabular-nums">{toFa(count)}</span>
              <span className="block text-sm text-muted">{label}</span>
            </span>
          </Link>
        ))}
      </section>

      {invitations.length > 0 && (
        <section id="invitations" className="card scroll-mt-24 p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">ارجاع‌های همکاران</h2>
          <p className="mb-4 mt-1 text-sm text-muted">همکاران شما دربارهٔ این مشاوره‌ها نظر شما را خواسته‌اند. در هر یک از این مشاوره‌ها پزشک مشاور هستید و پرونده و تاریخچهٔ بیمار در دسترس شماست.</p>
          <Invitations invitations={invitations} onChange={load} />
        </section>
      )}

      {unrecorded.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">در انتظار ثبت نتیجه</h2>
          <p className="mt-1 text-sm text-muted">این تماس‌ها برگزار شده است. خلاصهٔ مشاوره را برای بیمار ثبت کنید.</p>
          <AppointmentList appointments={unrecorded} patients={patients} cases={cases} patientHref={(id) => `/doctor/patient?id=${id}`} onChange={load} />
        </section>
      )}

      <section className="card p-5 sm:p-7" style={{ "--i": 3 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">نوبت‌های پیش رو</h2>
        {next.length === 0 ? <EmptyState compact icon={CalendarClock} title="نوبتی در پیش نیست" text="اکانت منیجرهای کلینیک از ساعات کاری شما برای بیماران نوبت رزرو می‌کنند." /> : <AppointmentList appointments={next.slice(0, 6)} patients={patients} cases={cases} patientHref={(id) => `/doctor/patient?id=${id}`} onChange={load} />}
        {next.length > 6 && (
          <Link href="/doctor/appointments" className="mt-2 inline-block text-sm font-semibold text-brand-600">
            همهٔ نوبت‌ها
          </Link>
        )}
      </section>
    </>
  );
}
