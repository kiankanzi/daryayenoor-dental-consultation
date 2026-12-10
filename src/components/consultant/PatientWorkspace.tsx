"use client";

import { Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CalendarClock, ClipboardList, FolderOpen, Plus, UserPlus, Wallet } from "lucide-react";
import BookingForm from "@/components/consultant/BookingForm";
import CaseWizard from "@/components/consultant/CaseWizard";
import TeamPicker from "@/components/consultant/TeamPicker";
import { PlanView } from "@/components/plan";
import { AppointmentList, CaseCard, PaymentList } from "@/components/records";
import { ReferralList } from "@/components/referrals";
import Segmented from "@/components/Segmented";
import { EmptyState } from "@/components/ui";
import { ChartTab, FilesTab, PatientHeader, defaultDentition } from "@/components/workspace";
import {
  ApiError,
  addPayment,
  answerReferral,
  cancelAppointment,
  getPatient,
  getToothMarks,
  listAppointments,
  listCases,
  listDoctors,
  listFiles,
  listPayments,
  listPlans,
  listReferrals,
  removePayment,
  setCaseTeam,
  type Appointment,
  type Case,
  type MediaFile,
  type Payment,
  type Referral,
  type TreatmentPlan,
  type User,
} from "@/lib/api";
import { PAYMENT_METHODS } from "@/lib/case-meta";
import { formatToman, toEn, toFa } from "@/lib/format";
import type { ToothMark } from "@/lib/tooth-states";

const TABS = [
  ["cases", "پرونده‌ها"],
  ["chart", "نمودار"],
  ["plan", "طرح درمان"],
  ["files", "مدارک"],
  ["payments", "پرداخت‌ها"],
] as const;
type Tab = (typeof TABS)[number][0];

/** A patient's whole file, for the people who coordinate their care: the consultant and the admin. */
interface Props {
  back: { href: string; label: string };
  /** address of the messages page of the same area */
  messages: string;
}

export default function PatientWorkspace({ back, messages }: Props) {
  // the patient is named in the address (?id=…), which is only known in the browser
  return (
    <Suspense fallback={null}>
      <Workspace back={back} messages={messages} />
    </Suspense>
  );
}

function Workspace({ back, messages }: Props) {
  const id = useSearchParams().get("id") ?? "";
  const [patient, setPatient] = useState<User | null>(null);
  const [missing, setMissing] = useState(false);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [marks, setMarks] = useState<ToothMark[]>([]);
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [plans, setPlans] = useState<TreatmentPlan[]>([]);
  const [tab, setTab] = useState<Tab>("cases");

  const load = useCallback(async () => {
    try {
      const p = await getPatient(id);
      const [d, c, a, m, f, pay, r, pl] = await Promise.all([listDoctors(), listCases(id), listAppointments(id), getToothMarks(id), listFiles(id), listPayments(id), listReferrals(id), listPlans(id)]);
      setReferrals(r);
      setPlans(pl);
      setDoctors(d);
      setCases(c);
      setAppointments(a);
      setMarks(m);
      setFiles(f);
      setPayments(pay);
      setPatient(p);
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
        <EmptyState icon={FolderOpen} title="این بیمار در دسترس شما نیست" text="فقط پروندهٔ بیمارانی را می‌بینید که خودتان پذیرفته‌اید." />
      </section>
    );
  if (!patient) return null;
  return (
    <>
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-brand-600">
        <ArrowRight size={16} />
        {back.label}
      </Link>

      <PatientHeader patient={patient} messagesHref={`${messages}?p=${patient.id}`} />

      <Segmented label="بخش‌های پروندهٔ بیمار" options={TABS} value={tab} onChange={setTab} className="sm:inline-grid sm:min-w-[36rem]" />

      <section key={tab} className="card fade p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
        {tab === "cases" && <CasesTab patient={patient} cases={cases} appointments={appointments} doctors={doctors} referrals={referrals} plans={plans} onChange={load} />}
        {tab === "chart" && <ChartTab patient={patient} marks={marks} onChange={load} role="consultant" />}
        {tab === "plan" &&
          (plans.length === 0 ? (
            <EmptyState icon={ClipboardList} title="طرح درمانی نوشته نشده است" text="پزشک اصلی هر پرونده پس از مشاوره، طرح درمان را می‌نویسد و برای بیمار ارسال می‌کند." />
          ) : (
            <div className="space-y-10">
              {plans.map((p) => (
                <PlanView key={p.id} plan={p} c={cases.find((c) => c.id === p.caseId)} doctors={doctors} marks={marks} />
              ))}
            </div>
          ))}
        {tab === "files" && <FilesTab patient={patient} files={files} cases={cases} onChange={load} />}
        {tab === "payments" && <PaymentsTab patient={patient} payments={payments} onChange={load} />}
      </section>
    </>
  );
}

/* ---------- cases ---------- */

function CasesTab({ patient, cases, appointments, doctors, referrals, plans, onChange }: { patient: User; cases: Case[]; appointments: Appointment[]; doctors: User[]; referrals: Referral[]; plans: TreatmentPlan[]; onChange: () => void }) {
  const [creating, setCreating] = useState(false);
  // which case has its team or booking panel open
  const [open, setOpen] = useState<{ id: string; panel: "team" | "booking" } | null>(null);

  if (creating)
    return (
      <>
        <h2 className="mb-6 text-lg font-extrabold">پروندهٔ جدید برای {patient.firstName}</h2>
        <CaseWizard
          patientId={patient.id}
          doctors={doctors}
          dentition={defaultDentition(patient)}
          onCancel={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            onChange();
          }}
        />
      </>
    );

  async function cancel(a: Appointment) {
    if (!window.confirm("این نوبت لغو می‌شود. ادامه می‌دهید؟")) return;
    await cancelAppointment(a.id);
    onChange();
  }
  async function answer(r: Referral, accept: boolean) {
    if (!accept && !window.confirm("این ارجاع از طرف بیمار رد می‌شود. ادامه می‌دهید؟")) return;
    await answerReferral(r.id, accept);
    onChange();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-extrabold">پرونده‌ها</h2>
        <button type="button" className="btn btn-primary mr-auto !py-2.5 text-sm" onClick={() => setCreating(true)}>
          <Plus size={18} />
          پروندهٔ جدید
        </button>
      </div>
      {cases.length === 0 ? (
        <EmptyState icon={FolderOpen} title="هنوز پرونده‌ای باز نشده است" text="پس از تماس با بیمار، مشکل او را در یک پروندهٔ جدید ثبت کنید." />
      ) : (
        <div className="mt-4 space-y-4">
          {cases.map((c) => (
            <div key={c.id}>
              <CaseCard c={c} appointments={appointments} doctors={doctors} plans={plans}>
                <button type="button" className="btn btn-quiet !py-2 text-sm" aria-expanded={open?.id === c.id && open.panel === "team"} onClick={() => setOpen(open?.id === c.id && open.panel === "team" ? null : { id: c.id, panel: "team" })}>
                  <UserPlus size={16} />
                  تیم درمان
                </button>
                <button type="button" className="btn btn-quiet !py-2 text-sm" aria-expanded={open?.id === c.id && open.panel === "booking"} onClick={() => setOpen(open?.id === c.id && open.panel === "booking" ? null : { id: c.id, panel: "booking" })}>
                  <CalendarClock size={16} />
                  رزرو نوبت
                </button>
              </CaseCard>
              {open?.id === c.id && (
                <div className="fade mx-2 rounded-b-2xl border border-t-0 border-line bg-canvas p-5">
                  {open.panel === "team" ? (
                    <TeamEditor
                      c={c}
                      doctors={doctors}
                      onSaved={() => {
                        setOpen(null);
                        onChange();
                      }}
                    />
                  ) : (
                    <BookingForm
                      c={c}
                      doctors={doctors}
                      onCancel={() => setOpen(null)}
                      onBooked={() => {
                        setOpen(null);
                        onChange();
                      }}
                    />
                  )}
                </div>
              )}
              {referrals.some((r) => r.caseId === c.id) && (
                <div className="mx-2 mt-3">
                  <p className="mb-2 text-sm font-semibold text-muted">ارجاع‌های این پرونده</p>
                  <ReferralList referrals={referrals.filter((r) => r.caseId === c.id)} doctors={doctors} onAnswerForPatient={answer} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {appointments.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-extrabold">نوبت‌ها</h2>
          <AppointmentList appointments={[...appointments].reverse()} doctors={doctors} cases={cases} onCancel={cancel} />
        </div>
      )}
    </>
  );
}

function TeamEditor({ c, doctors, onSaved }: { c: Case; doctors: User[]; onSaved: () => void }) {
  const [team, setTeam] = useState(c.doctorIds);
  const [lead, setLead] = useState(c.leadDoctorId);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    try {
      await setCaseTeam(c.id, team, lead);
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ذخیره انجام نشد.");
    }
  }
  return (
    <div className="space-y-4">
      <TeamPicker
        doctors={doctors}
        value={team}
        lead={lead}
        onChange={(ids, l) => {
          setTeam(ids);
          setLead(l);
        }}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-primary !py-2.5 text-sm" onClick={save}>
        ذخیرهٔ تیم درمان
      </button>
    </div>
  );
}

/* ---------- payments ---------- */

function PaymentsTab({ patient, payments, onChange }: { patient: User; payments: Payment[]; onChange: () => void }) {
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [method, setMethod] = useState(PAYMENT_METHODS[0]);
  const [error, setError] = useState<string | null>(null);
  const value = Number(toEn(amount).replace(/\D/g, ""));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await addPayment(patient.id, { amount: value, description, method });
      setAmount("");
      setDescription("");
      setError(null);
      onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ثبت پرداخت انجام نشد.");
    }
  }
  async function remove(p: Payment) {
    if (!window.confirm("این پرداخت از سوابق بیمار حذف می‌شود. ادامه می‌دهید؟")) return;
    await removePayment(p.id);
    onChange();
  }

  return (
    <>
      <h2 className="text-lg font-extrabold">پرداخت‌ها</h2>
      <p className="mt-1 text-sm text-muted">پرداخت در برنامه انجام نمی‌شود؛ مبالغ دریافت‌شده را اینجا ثبت کنید تا بیمار در حساب خود ببیند.</p>
      <form onSubmit={submit} noValidate className="mt-4 grid gap-3 rounded-2xl border border-line bg-canvas p-4 sm:grid-cols-[1fr_1.4fr_auto_auto] sm:items-end">
        <label className="block text-sm font-semibold">
          مبلغ (تومان)
          <input className="field mt-2 text-left tabular-nums" dir="ltr" inputMode="numeric" value={value ? toFa(value.toLocaleString("en-US")) : ""} onChange={(e) => setAmount(e.target.value)} placeholder="350,000" />
        </label>
        <label className="block text-sm font-semibold">
          بابت
          <input className="field mt-2" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="مثلاً: هزینهٔ مشاوره" />
        </label>
        <label className="block text-sm font-semibold">
          روش
          <select className="field mt-2" value={method} onChange={(e) => setMethod(e.target.value)}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          ثبت پرداخت
        </button>
        {value > 0 && <p className="text-sm text-muted sm:col-span-4">{formatToman(value)}</p>}
        {error && (
          <p role="alert" className="text-sm text-danger sm:col-span-4">
            {error}
          </p>
        )}
      </form>
      {payments.length === 0 ? (
        <EmptyState icon={Wallet} title="پرداختی ثبت نشده است" text="پس از دریافت هزینهٔ مشاوره یا درمان، آن را اینجا ثبت کنید." />
      ) : (
        <div className="mt-5">
          <PaymentList payments={payments} onRemove={remove} />
        </div>
      )}
    </>
  );
}
