"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Ban, ChevronLeft, Pencil, RotateCcw, Search, UserPlus, UsersRound } from "lucide-react";
import PersonForm from "@/components/admin/PersonForm";
import { StatusPill } from "@/components/records";
import { EmptyState, PageHeader } from "@/components/ui";
import { ApiError, assignConsultant, caseStatus, createUser, displayName, listAllPatients, listAppointments, listCases, listPlans, listUsers, setUserActive, updateUser, type Appointment, type Case, type TreatmentPlan, type User } from "@/lib/api";
import { formatJalali, formatMobile, toEn, toFa } from "@/lib/format";
import { LoadingList } from "@/components/Loading";

interface Row {
  patient: User;
  cases: Case[];
  appointments: Appointment[];
  plans: TreatmentPlan[];
}

export default function AdminPatientsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [consultants, setConsultants] = useState<User[]>([]);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [patients, users] = await Promise.all([listAllPatients(), listUsers()]);
    setConsultants(users.filter((u) => u.role === "consultant"));
    setRows(await Promise.all(patients.map(async (patient) => ({ patient, cases: await listCases(patient.id), appointments: await listAppointments(patient.id), plans: await listPlans(patient.id) }))));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = toEn(query).trim();
    if (!rows || !q) return rows;
    return rows.filter(({ patient }) => displayName(patient).includes(q) || patient.mobile.includes(q));
  }, [rows, query]);

  async function act(work: () => Promise<unknown>) {
    try {
      await work();
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تغییر انجام نشد.");
    }
    load();
  }
  function toggle(p: User) {
    const off = !p.disabledAt;
    if (off && !window.confirm(`${displayName(p)} دیگر نمی‌تواند وارد برنامه شود. پرونده و سوابق او باقی می‌ماند و نوبت‌های پیش روی او لغو می‌شود. ادامه می‌دهید؟`)) return;
    act(() => setUserActive(p.id, !off));
  }

  return (
    <>
      <PageHeader title="بیماران" text="همهٔ بیماران کلینیک. اکانت منیجر هر بیمار را می‌توانید تغییر دهید و وارد پروندهٔ او شوید.">
        <button type="button" className="btn btn-primary !py-2.5 text-sm" onClick={() => setAdding((v) => !v)}>
          <UserPlus size={18} />
          افزودن بیمار
        </button>
      </PageHeader>

      {adding && (
        <section className="card p-5 sm:p-7">
          <h2 className="mb-3 text-lg font-extrabold">بیمار جدید</h2>
          <PersonForm
            role="patient"
            submitLabel="افزودن بیمار"
            onCancel={() => setAdding(false)}
            onSubmit={async (input) => {
              await createUser("patient", input);
              setAdding(false);
              load();
            }}
          />
          <p className="mt-2 text-xs leading-6 text-muted">بیمار با همین شماره وارد می‌شود، تاریخ تولد و جنسیت خود را تکمیل می‌کند و سپس در صف انتظار اکانت منیجر قرار می‌گیرد.</p>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {rows === null ? <LoadingList /> : rows.length === 0 ? (
        <section className="card">
          <EmptyState icon={UsersRound} title="هنوز بیماری ثبت نشده است" text="بیماران با ثبت‌نام در برنامه، یا با افزودن توسط شما، اینجا دیده می‌شوند." />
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
              {shown?.map(({ patient: p, cases, appointments, plans }) => (
                <li key={p.id} className="py-4" data-patient={p.id}>
                  <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 ${p.disabledAt ? "opacity-55" : ""}`}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{p.firstName?.[0] ?? "؟"}</span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-bold">
                        {displayName(p) || "بدون نام"}
                        {p.disabledAt && <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-semibold text-muted">غیرفعال</span>}
                      </p>
                      <p className="text-sm text-muted">
                        <span dir="ltr">{formatMobile(p.mobile)}</span>، عضویت از {formatJalali(p.createdAt)}
                      </p>
                    </div>
                    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-sm sm:mr-auto sm:w-auto sm:flex-nowrap">
                      {!p.profileCompletedAt ? (
                        <span className="whitespace-nowrap rounded-full bg-note px-2.5 py-1 text-xs font-semibold text-note-ink">ثبت‌نام کامل نشده</span>
                      ) : (
                        <>
                          {cases[0] ? (
                            <>
                              <span className="hidden whitespace-nowrap text-muted lg:inline">{toFa(cases.length)} مشاوره</span>
                              <StatusPill status={caseStatus(cases[0], appointments, plans)} />
                            </>
                          ) : (
                            <span className="whitespace-nowrap rounded-full bg-note px-2.5 py-1 text-xs font-semibold text-note-ink">{p.consultantId ? "بدون مشاوره" : "در صف انتظار"}</span>
                          )}
                          <select aria-label={`اکانت منیجر ${displayName(p)}`} className="field !w-auto min-w-44 flex-1 !py-2 text-sm sm:flex-none" value={p.consultantId ?? ""} onChange={(e) => {
                            const to = consultants.find((c) => c.id === e.target.value);
                            if (!to) return;
                            // moving a patient is announced to both sides, so it is never done on a slip of the hand
                            if (p.consultantId && !window.confirm(`${displayName(p)} از این پس با ${displayName(to)} کار می‌کند و هر دو از این تغییر باخبر می‌شوند. ادامه می‌دهید؟`)) return;
                            act(() => assignConsultant(p.id, to.id));
                          }}>
                            {!p.consultantId && <option value="">بدون اکانت منیجر</option>}
                            {consultants
                              .filter((c) => !c.disabledAt || c.id === p.consultantId)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  اکانت منیجر: {displayName(c)}
                                  {c.disabledAt ? " (غیرفعال)" : ""}
                                </option>
                              ))}
                          </select>
                        </>
                      )}
                      <div className="mr-auto flex shrink-0 items-center">
                      <button type="button" aria-label={`ویرایش ${displayName(p)}`} onClick={() => setEditing(editing === p.id ? null : p.id)} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-brand-50 hover:text-brand-600">
                        <Pencil size={15} />
                      </button>
                      <button type="button" aria-label={p.disabledAt ? `فعال کردن ${displayName(p)}` : `غیرفعال کردن ${displayName(p)}`} onClick={() => toggle(p)} className={`grid h-9 w-9 place-items-center rounded-full hover:bg-brand-50 ${p.disabledAt ? "text-emerald-700" : "text-muted hover:text-danger"}`}>
                        {p.disabledAt ? <RotateCcw size={15} /> : <Ban size={15} />}
                      </button>
                      <Link href={`/admin/patient?id=${p.id}`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 font-semibold text-brand-600 hover:bg-brand-50 sm:px-3">
                        مشاوره
                        <ChevronLeft size={16} />
                      </Link>
                      </div>
                    </div>
                  </div>
                  {editing === p.id && (
                    <div className="mt-3">
                      <PersonForm
                        role="patient"
                        person={p}
                        submitLabel="ذخیرهٔ تغییرات"
                        onCancel={() => setEditing(null)}
                        onSubmit={async (input) => {
                          await updateUser(p.id, input);
                          setEditing(null);
                          load();
                        }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
