"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { CalendarClock } from "lucide-react";
import AppointmentRows from "@/components/doctor/AppointmentRows";
import { EmptyState, PageHeader } from "@/components/ui";
import { listCases, listDoctorAppointments, listDoctorPatients, type Appointment, type Case, type User } from "@/lib/api";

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
  useEffect(() => {
    load();
  }, [load]);

  if (appointments === null) return <PageHeader title="نوبت‌ها" />;
  const now = Date.now();
  const next = appointments.filter((a) => a.status === "booked" && new Date(a.start).getTime() > now);
  const unrecorded = appointments.filter((a) => a.status === "booked" && new Date(a.start).getTime() <= now);
  const rest = appointments.filter((a) => a.status !== "booked").reverse();

  return (
    <>
      <PageHeader title="نوبت‌ها" text="نوبت‌های مشاورهٔ شما. نوبت‌ها را مشاوران کلینیک از ساعات کاری شما رزرو می‌کنند." />
      {unrecorded.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">در انتظار ثبت نتیجه</h2>
          <AppointmentRows appointments={unrecorded} patients={patients} cases={cases} onChange={load} />
        </section>
      )}
      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">پیش رو</h2>
        {next.length === 0 ? <EmptyState icon={CalendarClock} title="نوبتی در پیش نیست" text="وقتی مشاور برای بیماری نوبت رزرو کند، اینجا دیده می‌شود." /> : <AppointmentRows appointments={next} patients={patients} cases={cases} onChange={load} />}
      </section>
      {rest.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">انجام‌شده و لغوشده</h2>
          <AppointmentRows appointments={rest} patients={patients} cases={cases} onChange={load} />
        </section>
      )}
    </>
  );
}
