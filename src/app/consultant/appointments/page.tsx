"use client";

import { useCallback, useState, type CSSProperties } from "react";
import { CalendarClock } from "lucide-react";
import { AppointmentList, useNow } from "@/components/appointments";
import { EmptyState, PageHeader } from "@/components/ui";
import { useLive } from "@/components/chat/useUnread";
import { listDoctors, listMyAppointments, listMyPatients, upcoming, type Appointment, type User } from "@/lib/api";
import { LoadingList } from "@/components/Loading";

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [patients, setPatients] = useState<User[]>([]);

  const load = useCallback(async () => {
    const [a, d, p] = await Promise.all([listMyAppointments(), listDoctors(), listMyPatients()]);
    setDoctors(d);
    setPatients(p);
    setAppointments(a);
  }, []);
  // a booking, a move or a cancellation made on another device shows up by itself
  useLive(load);

  useNow();
  if (appointments === null)
    return (
      <>
        <PageHeader title="نوبت‌ها" />
        <LoadingList />
      </>
    );
  const next = upcoming(appointments);
  const rest = appointments.filter((a) => !next.includes(a)).reverse();
  const href = (id: string) => `/consultant/patient?id=${id}`;

  return (
    <>
      <PageHeader title="نوبت‌ها" text="نوبت‌های مشاورهٔ بیماران شما." />
      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">پیش رو</h2>
        {next.length === 0 ? <EmptyState icon={CalendarClock} title="نوبتی در پیش نیست" text="نوبت‌ها را از داخل پروندهٔ هر بیمار رزرو کنید." /> : <AppointmentList appointments={next} doctors={doctors} patients={patients} patientHref={href} onChange={load} />}
      </section>
      {rest.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">گذشته و لغوشده</h2>
          <AppointmentList appointments={rest} doctors={doctors} patients={patients} patientHref={href} />
        </section>
      )}
    </>
  );
}
