"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { CalendarClock } from "lucide-react";
import { AppointmentList } from "@/components/records";
import { EmptyState, PageHeader } from "@/components/ui";
import { cancelAppointment, listDoctors, listMyAppointments, listMyPatients, upcoming, type Appointment, type User } from "@/lib/api";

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
  useEffect(() => {
    load();
  }, [load]);

  async function cancel(a: Appointment) {
    if (!window.confirm("این نوبت لغو می‌شود. ادامه می‌دهید؟")) return;
    await cancelAppointment(a.id);
    load();
  }

  if (appointments === null) return <PageHeader title="نوبت‌ها" />;
  const next = upcoming(appointments);
  const rest = appointments.filter((a) => !next.includes(a)).reverse();

  return (
    <>
      <PageHeader title="نوبت‌ها" text="نوبت‌های مشاورهٔ بیماران شما." />
      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
        <h2 className="text-lg font-extrabold">پیش رو</h2>
        {next.length === 0 ? <EmptyState icon={CalendarClock} title="نوبتی در پیش نیست" text="نوبت‌ها را از داخل پروندهٔ هر بیمار رزرو کنید." /> : <AppointmentList appointments={next} doctors={doctors} patients={patients} onCancel={cancel} />}
      </section>
      {rest.length > 0 && (
        <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-lg font-extrabold">گذشته و لغوشده</h2>
          <AppointmentList appointments={rest} doctors={doctors} patients={patients} />
        </section>
      )}
    </>
  );
}
