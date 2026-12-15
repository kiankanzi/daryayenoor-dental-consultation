"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ChevronLeft, Search, Star, UsersRound } from "lucide-react";
import { StatusPill } from "@/components/records";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { caseStatus, displayName, listAppointments, listCases, listDoctorPatients, listPlans, upcoming, type Appointment, type Case, type TreatmentPlan, type User } from "@/lib/api";
import { ageFromBirthYear, formatDateTime, toEn, toFa } from "@/lib/format";
import { Loading, LoadingList } from "@/components/Loading";

interface Row {
  patient: User;
  cases: Case[];
  appointments: Appointment[];
  plans: TreatmentPlan[];
}

export default function DoctorPatientsPage() {
  const { user } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    (async () => {
      const patients = await listDoctorPatients();
      setRows(await Promise.all(patients.map(async (patient) => ({ patient, cases: await listCases(patient.id), appointments: await listAppointments(patient.id), plans: await listPlans(patient.id) }))));
    })();
  }, []);

  const shown = useMemo(() => {
    const q = toEn(query).trim();
    if (!rows || !q) return rows;
    return rows.filter(({ patient }) => displayName(patient).includes(q) || patient.mobile.includes(q));
  }, [rows, query]);

  if (!user) return <Loading />;
  return (
    <>
      <PageHeader title="بیماران" text="بیمارانی که در مشاوره‌هایشان پزشک اصلی یا پزشک مشاور هستید." />
      {rows === null ? <LoadingList /> : rows.length === 0 ? (
        <section className="card">
          <EmptyState icon={UsersRound} title="هنوز بیماری ندارید" text="وقتی اکانت منیجر مشاوره‌ای را به شما بسپارد یا همکاری مشاوره‌ای را به شما ارجاع دهد، بیمار اینجا دیده می‌شود." />
        </section>
      ) : (
        <section className="card p-4 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
          <label className="relative block">
            <span className="sr-only">جست‌وجوی بیمار</span>
            <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-faint" />
            <input className="field !pr-11" placeholder="جست‌وجو با نام یا موبایل" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {shown && shown.length === 0 ? (
            <p className="px-2 py-10 text-center text-muted">بیماری با این مشخصات پیدا نشد.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {shown?.map(({ patient, cases, appointments, plans }) => {
                const mine = cases.filter((c) => c.doctorIds.includes(user.id));
                const next = upcoming(appointments).find((a) => a.doctorId === user.id);
                const lead = mine.some((c) => c.leadDoctorId === user.id);
                return (
                  <li key={patient.id}>
                    <Link href={`/doctor/patient?id=${patient.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-2 py-4 transition-colors hover:bg-brand-50/60">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{patient.firstName?.[0]}</span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-bold">
                          {displayName(patient)}
                          {lead && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                              <Star size={11} className="fill-brand-600 text-brand-600" />
                              پزشک اصلی
                            </span>
                          )}
                        </span>
                        <span className="block text-sm text-muted">
                          {patient.birthYear && <>{toFa(ageFromBirthYear(patient.birthYear))} ساله، </>}
                          {mine.map((c) => c.title).join("، ")}
                        </span>
                      </span>
                      <span className="mr-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm text-muted">
                        {next && <span className="font-semibold text-emerald-700">{formatDateTime(next.start)}</span>}
                        {mine[0] && <StatusPill status={caseStatus(mine[0], appointments, plans)} />}
                      </span>
                      <ChevronLeft size={18} className="shrink-0 text-faint transition-transform group-hover:-translate-x-1 group-hover:text-brand-600" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
