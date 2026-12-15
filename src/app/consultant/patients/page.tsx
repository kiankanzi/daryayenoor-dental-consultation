"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ChevronLeft, Search, UsersRound } from "lucide-react";
import { StatusPill } from "@/components/records";
import { EmptyState, PageHeader } from "@/components/ui";
import { caseStatus, displayName, listAppointments, listCases, listMyPatients, listPlans, upcoming, type Appointment, type Case, type TreatmentPlan, type User } from "@/lib/api";
import { formatDateTime, formatMobile, toEn, toFa } from "@/lib/format";
import { LoadingList } from "@/components/Loading";

interface Row {
  patient: User;
  cases: Case[];
  appointments: Appointment[];
  plans: TreatmentPlan[];
}

export default function PatientsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    (async () => {
      const patients = await listMyPatients();
      setRows(await Promise.all(patients.map(async (patient) => ({ patient, cases: await listCases(patient.id), appointments: await listAppointments(patient.id), plans: await listPlans(patient.id) }))));
    })();
  }, []);

  const shown = useMemo(() => {
    const q = toEn(query).trim();
    if (!rows || !q) return rows;
    return rows.filter(({ patient }) => displayName(patient).includes(q) || patient.mobile.includes(q));
  }, [rows, query]);

  return (
    <>
      <PageHeader title="بیماران من" text="بیمارانی که پذیرفته‌اید. برای کار روی پرونده، بیمار را باز کنید." />
      {rows === null ? <LoadingList /> : rows.length === 0 ? (
        <section className="card">
          <EmptyState icon={UsersRound} title="هنوز بیماری نپذیرفته‌اید" text="از صف انتظار، بیماری را بپذیرید تا اینجا نمایش داده شود." />
        </section>
      ) : (
        <section className="card p-4 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
          <label className="relative block">
            <span className="sr-only">جست‌وجوی بیمار</span>
            <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-faint" />
            <input className="field !pr-11" placeholder="جست‌وجو با نام، موبایل یا کد ملی" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {shown && shown.length === 0 ? (
            <p className="px-2 py-10 text-center text-muted">بیماری با این مشخصات پیدا نشد.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {shown?.map(({ patient, cases, appointments, plans }) => {
                const next = upcoming(appointments)[0];
                const latest = cases[0];
                return (
                  <li key={patient.id}>
                    <Link href={`/consultant/patient?id=${patient.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-2 py-4 transition-colors hover:bg-brand-50/60">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{patient.firstName?.[0]}</span>
                      <span className="min-w-0">
                        <span className="block font-bold">{displayName(patient)}</span>
                        <span dir="ltr" className="block text-right text-sm text-muted">
                          {formatMobile(patient.mobile)}
                        </span>
                      </span>
                      <span className="mr-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm text-muted">
                        {next && <span className="font-semibold text-emerald-700">{formatDateTime(next.start)}</span>}
                        {latest ? (
                          <>
                            <span>{toFa(cases.length)} مشاوره</span>
                            <StatusPill status={caseStatus(latest, appointments, plans)} />
                          </>
                        ) : (
                          <span className="rounded-full bg-note px-2.5 py-1 text-xs font-semibold text-note-ink">بدون مشاوره</span>
                        )}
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
