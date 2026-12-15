"use client";

import { useCallback, useState, type CSSProperties } from "react";
import { CalendarClock } from "lucide-react";
import { AppointmentList, useNow } from "@/components/appointments";
import { EmptyState, PageHeader } from "@/components/ui";
import { useLive } from "@/components/chat/useUnread";
import { appointmentPhase, listCases, listDoctorAppointments, listDoctorPatients, upcoming, type Appointment, type Case, type User } from "@/lib/api";
import { LoadingList } from "@/components/Loading";

export default function DoctorAppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [patients, setPatients] = useState<User[]>([]);
  const [cases, setCases] = useState<Case[]>([]);

  const load = useCallback(async () => {
    const [a, p] = await Promise.all([listDoctorAppointments(), listDoctorPatients()]);
    setCases((await Promise.all(p.map((x) => listCases(x.id)))).flat());
    setPatients(p);
    setAppointments(a);
  }, []);
  // a booking, a move or a cancellation made on another device shows up by itself
  useLive(load);

  const now = useNow();
  if (appointments === null)
    return (
      <>
        <PageHeader title="نوبت‌ها" />
        <LoadingList />
      </>
    );
  const next = upcoming(appointments);
  const unrecorded = appointments.filter((a) => appointmentPhase(a, now) === "held");
  const rest = appointments.filter((a) => !next.includes(a) && !unrecorded.includes(a)).reverse();
  const href = (id: string) => `/doctor/patient?id=${id}`;

  return (
    <>
      <PageHeader title="نوبت‌ها" text="نوبت‌های مشاورهٔ شما. نوبت‌ها را اکانت منیجرهای کلینیک از ساعات کاری شما رزرو می‌کنند." />
      {unrecorded.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">در انتظار ثبت نتیجه</h2>
          <AppointmentList appointments={unrecorded} patients={patients} cases={cases} patientHref={href} onChange={load} />
        </section>
      )}
      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">پیش رو</h2>
        {next.length === 0 ? <EmptyState icon={CalendarClock} title="نوبتی در پیش نیست" text="وقتی اکانت منیجر برای بیماری نوبت رزرو کند، اینجا دیده می‌شود." /> : <AppointmentList appointments={next} patients={patients} cases={cases} patientHref={href} onChange={load} />}
      </section>
      {rest.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">گذشته و لغوشده</h2>
          <AppointmentList appointments={rest} patients={patients} cases={cases} patientHref={href} onChange={load} />
        </section>
      )}
    </>
  );
}
