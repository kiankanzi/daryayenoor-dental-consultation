"use client";

import { Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ClipboardList, FolderOpen, Forward, Stethoscope } from "lucide-react";
import { AppointmentList } from "@/components/appointments";
import DiagnosisForm from "@/components/doctor/DiagnosisForm";
import { PlanEditor, PlanView } from "@/components/plan";
import { CaseCard, DiagnosisView } from "@/components/records";
import { ReferralForm, ReferralList } from "@/components/referrals";
import Segmented from "@/components/Segmented";
import { useSession } from "@/components/SessionProvider";
import { EmptyState } from "@/components/ui";
import { ChartTab, FilesTab, PatientHeader } from "@/components/workspace";
import { displayName, getPatient, getToothMarks, listAppointments, listCases, listDoctors, listFiles, listPlans, listReferrals, type Appointment, type Case, type MediaFile, type Referral, type TreatmentPlan, type User } from "@/lib/api";
import type { ToothMark } from "@/lib/tooth-states";
import { Loading } from "@/components/Loading";

const TABS = [
  ["cases", "تاریخچه"],
  ["diagnosis", "تشخیص"],
  ["chart", "نمودار"],
  ["plan", "طرح درمان"],
  ["files", "مدارک"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function DoctorPatientPage() {
  // the patient is named in the address (?id=…), which is only known in the browser
  return (
    <Suspense fallback={null}>
      <Workspace />
    </Suspense>
  );
}

interface Data {
  patient: User;
  doctors: User[];
  cases: Case[];
  appointments: Appointment[];
  marks: ToothMark[];
  files: MediaFile[];
  referrals: Referral[];
  plans: TreatmentPlan[];
}

function Workspace() {
  const id = useSearchParams().get("id") ?? "";
  const { user } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<Tab>("cases");
  const [planCase, setPlanCase] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const patient = await getPatient(id);
      const [doctors, cases, appointments, marks, files, referrals, plans] = await Promise.all([listDoctors(), listCases(id), listAppointments(id), getToothMarks(id), listFiles(id), listReferrals(id), listPlans(id)]);
      setData({ patient, doctors, cases, appointments, marks, files, referrals, plans });
    } catch {
      setMissing(true);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (missing)
    return (
      <section className="card">
        <EmptyState icon={FolderOpen} title="این بیمار در دسترس شما نیست" text="فقط پروندهٔ بیمارانی را می‌بینید که پزشک اصلی یا پزشک مشاور آن‌ها هستید." />
      </section>
    );
  if (!data || !user) return <Loading />;
  const { patient } = data;
  const mine = data.cases.filter((c) => c.doctorIds.includes(user.id));
  const chosen = mine.find((c) => c.id === planCase) ?? mine.find((c) => c.leadDoctorId === user.id) ?? mine[0];

  return (
    <>
      <Link href="/doctor/patients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-brand-600">
        <ArrowRight size={16} />
        بیماران
      </Link>
      <PatientHeader patient={patient} messagesHref={`/doctor/messages?p=${patient.id}`} preferred={data.doctors.find((d) => d.id === patient.preferredDoctorId)} />
      <Segmented label="بخش‌های پروندهٔ بیمار" options={TABS} value={tab} onChange={setTab} className="sm:inline-grid sm:min-w-[36rem]" />

      <section key={tab} className="card fade p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
        {tab === "cases" && (
          <CasesTab
            data={data}
            me={user}
            onChange={load}
            onOpen={(c, where) => {
              setPlanCase(c.id);
              setTab(where);
            }}
          />
        )}
        {tab === "chart" && <ChartTab patient={patient} marks={data.marks} />}
        {(tab === "plan" || tab === "diagnosis") && (
          <>
            {mine.length > 1 && (
              <div className="mb-5 flex flex-wrap gap-2">
                {mine.map((c) => (
                  <button key={c.id} type="button" aria-pressed={c.id === chosen?.id} onClick={() => setPlanCase(c.id)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${c.id === chosen?.id ? "border-brand-600 bg-brand-600 text-white" : "border-line text-muted hover:border-brand-300"}`}>
                    {c.title}
                  </button>
                ))}
              </div>
            )}
            {!chosen ? (
              <EmptyState icon={FolderOpen} title="مشاوره‌ای با شما نیست" text="تشخیص و طرح درمان برای مشاوره‌هایی نوشته می‌شود که پزشک آن‌ها هستید." />
            ) : tab === "plan" ? (
              <PlanTab key={chosen.id} c={chosen} data={data} me={user} onChange={load} />
            ) : (
              <DiagnosisTab key={chosen.id} c={chosen} data={data} me={user} onChange={load} />
            )}
          </>
        )}
        {tab === "files" && <FilesTab patient={patient} files={data.files} cases={data.cases} onChange={load} />}
      </section>
    </>
  );
}

function CasesTab({ data, me, onChange, onOpen }: { data: Data; me: User; onChange: () => void; onOpen: (c: Case, where: "plan" | "diagnosis") => void }) {
  const { cases, doctors, appointments, referrals, plans } = data;
  const [referring, setReferring] = useState<string | null>(null);
  const myAppointments = appointments.filter((a) => a.doctorId === me.id).reverse();
  const others = appointments.filter((a) => a.doctorId !== me.id).reverse();

  return (
    <>
      <h2 className="text-lg font-extrabold">مشاوره‌ها</h2>
      <div className="mt-4 space-y-4">
        {cases.map((c) => {
          const onTeam = c.doctorIds.includes(me.id);
          const ofCase = referrals.filter((r) => r.caseId === c.id);
          return (
            <div key={c.id}>
              <CaseCard c={c} appointments={appointments} doctors={doctors} plans={plans}>
                {c.closedAt ? (
                  <p className="text-sm text-muted">این مشاوره بسته شده است و تغییری در آن ثبت نمی‌شود.</p>
                ) : onTeam ? (
                  <>
                    <button type="button" className="btn btn-quiet !py-2 text-sm" aria-expanded={referring === c.id} onClick={() => setReferring(referring === c.id ? null : c.id)}>
                      <Forward size={16} className="-scale-x-100" />
                      ارجاع به همکار
                    </button>
                    <button type="button" className="btn btn-quiet !py-2 text-sm" onClick={() => onOpen(c, "diagnosis")}>
                      <Stethoscope size={16} />
                      {c.diagnosis ? "تشخیص" : "ثبت تشخیص"}
                    </button>
                    <button type="button" className="btn btn-quiet !py-2 text-sm" onClick={() => onOpen(c, "plan")}>
                      <ClipboardList size={16} />
                      طرح درمان
                    </button>
                  </>
                ) : (
                  <p className="text-sm text-muted">شما پزشک این مشاوره نیستید.</p>
                )}
              </CaseCard>
              {referring === c.id && (
                <div className="fade mx-2 rounded-b-2xl border border-t-0 border-line bg-canvas p-5">
                  <ReferralForm
                    c={c}
                    doctors={doctors}
                    viewerId={me.id}
                    onCancel={() => setReferring(null)}
                    onDone={() => {
                      setReferring(null);
                      onChange();
                    }}
                  />
                </div>
              )}
              {ofCase.length > 0 && (
                <div className="mx-2 mt-3">
                  <p className="mb-2 text-sm font-semibold text-muted">ارجاع‌های این مشاوره</p>
                  <ReferralList referrals={ofCase} doctors={doctors} viewerId={me.id} onChange={onChange} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {myAppointments.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-extrabold">نوبت‌های شما با این بیمار</h2>
          <AppointmentList appointments={myAppointments} cases={cases} onChange={onChange} />
        </div>
      )}
      {others.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-extrabold">نوبت‌های بیمار با همکاران</h2>
          <AppointmentList appointments={others} doctors={doctors} cases={cases} />
        </div>
      )}
    </>
  );
}

function PlanTab({ c, data, me, onChange }: { c: Case; data: Data; me: User; onChange: () => void }) {
  const plan = data.plans.find((p) => p.caseId === c.id);
  if (c.diagnosis?.noPlan && !plan?.items.length) return <EmptyState icon={ClipboardList} title="طرح درمانی لازم نیست" text={c.closedAt ? "پزشک اصلی پس از تشخیص، درمانی لازم ندانست و مشاوره با همان تشخیص بسته شد." : "در تشخیص این مشاوره آمده است که طرح درمانی لازم نیست. اگر درمانی لازم است، آن را در فرم تشخیص تغییر دهید."} />;
  if (c.leadDoctorId === me.id) return <PlanEditor c={c} plan={plan} doctors={data.doctors} me={me} onChange={onChange} person={data.patient} />;
  const lead = displayName(data.doctors.find((d) => d.id === c.leadDoctorId));
  if (!plan) return <EmptyState icon={ClipboardList} title="طرح درمانی نوشته نشده است" text={`طرح درمان این مشاوره را پزشک اصلی، ${lead}، می‌نویسد. نظر خود را در پاسخ ارجاع بنویسید.`} />;
  return (
    <>
      <p className="mb-5 rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-700">طرح درمان این مشاوره را پزشک اصلی، {lead}، می‌نویسد.</p>
      <PlanView plan={plan} c={c} doctors={data.doctors} />
    </>
  );
}

/** The diagnosis of a case: a form for its main doctor, a read view for a consulting doctor. */
function DiagnosisTab({ c, data, me, onChange }: { c: Case; data: Data; me: User; onChange: () => void }) {
  const lead = displayName(data.doctors.find((d) => d.id === c.leadDoctorId));
  if (c.closedAt || c.leadDoctorId !== me.id)
    return (
      <>
        <h2 className="text-lg font-extrabold">تشخیص: {c.title}</h2>
        <p className="mb-5 mt-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-700">{c.closedAt ? "این مشاوره بسته شده است و تغییری در آن ثبت نمی‌شود." : `تشخیص این مشاوره را پزشک اصلی، ${lead}، ثبت می‌کند.`}</p>
        {c.diagnosis ? <DiagnosisView diagnosis={c.diagnosis} doctors={data.doctors} /> : <EmptyState icon={Stethoscope} title="تشخیصی ثبت نشده است" text="پزشک اصلی پس از مشاوره، تشخیص خود را در فرم ثبت می‌کند." />}
      </>
    );
  return (
    <>
      <h2 className="mb-5 text-lg font-extrabold">تشخیص: {c.title}</h2>
      <DiagnosisForm c={c} patient={data.patient} onSaved={onChange} />
    </>
  );
}
