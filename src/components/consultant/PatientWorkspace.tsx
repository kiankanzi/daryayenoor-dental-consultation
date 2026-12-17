"use client";

import { Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CalendarClock, ClipboardList, FolderCheck, FolderOpen, PhoneCall, Plus, UserPlus, Wallet } from "lucide-react";
import BookingForm from "@/components/consultant/BookingForm";
import CaseWizard from "@/components/consultant/CaseWizard";
import TeamPicker from "@/components/consultant/TeamPicker";
import { PlanView } from "@/components/plan";
import { AppointmentList } from "@/components/appointments";
import { CaseCard, PaymentList } from "@/components/records";
import { ReferralList } from "@/components/referrals";
import Tabs from "@/components/Tabs";
import { EmptyState } from "@/components/ui";
import { attempt } from "@/components/Toast";
import { ChartTab, FilesTab, PatientHeader } from "@/components/workspace";
import {
  ApiError,
  addPayment,
  confirmContact,
  displayName,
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
  setCaseClosed,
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
import { amountDigits, formatAmount, formatToman } from "@/lib/format";
import type { ToothMark } from "@/lib/tooth-states";
import { Loading } from "@/components/Loading";

const TABS = [
  ["cases", "تاریخچه"],
  ["chart", "نمودار"],
  ["plan", "طرح درمان"],
  ["files", "مدارک"],
  ["payments", "پرداخت‌ها"],
] as const;
type Tab = (typeof TABS)[number][0];

/** A patient's whole file, for the people who coordinate their care: the account manager and the admin. */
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
  if (!patient) return <Loading />;
  return (
    <>
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowRight size={16} />
        {back.label}
      </Link>

      <PatientHeader patient={patient} messagesHref={`${messages}?p=${patient.id}`} preferred={doctors.find((d) => d.id === patient.preferredDoctorId)} />

      {patient.profileCompletedAt && !patient.contactedAt && <ContactGate patient={patient} onChange={load} />}

      <Tabs label="بخش‌های پروندهٔ بیمار" options={TABS} value={tab} onChange={setTab} />

      {/* the consultations are cards of their own; every other section sits on one card */}
      <section key={tab} className={tab === "cases" ? "fade" : "card fade p-5 sm:p-7"} style={{ "--i": 2 } as CSSProperties}>
        {tab === "cases" && <CasesTab patient={patient} cases={cases} appointments={appointments} doctors={doctors} referrals={referrals} plans={plans} onChange={load} />}
        {tab === "chart" && <ChartTab patient={patient} marks={marks} />}
        {tab === "plan" &&
          (plans.length === 0 ? (
            cases.some((c) => c.diagnosis?.noPlan) ? (
              <EmptyState icon={ClipboardList} title="طرح درمانی لازم نبود" text={`پزشک پس از تشخیص، برای ${cases.filter((c) => c.diagnosis?.noPlan).map((c) => `«${c.title}»`).join("، ")} درمانی لازم ندانست و مشاوره با همان تشخیص بسته شد.`} />
            ) : (
              <EmptyState icon={ClipboardList} title="طرح درمانی نوشته نشده است" text="پزشک اصلی هر مشاوره پس از گفت‌وگو با بیمار، طرح درمان را می‌نویسد و برای بیمار ارسال می‌کند." />
            )
          ) : (
            <div className="space-y-10">
              {plans.map((p) => (
                <PlanView key={p.id} plan={p} c={cases.find((c) => c.id === p.caseId)} doctors={doctors} />
              ))}
            </div>
          ))}
        {tab === "files" && <FilesTab patient={patient} files={files} cases={cases} onChange={load} />}
        {tab === "payments" && <PaymentsTab patient={patient} payments={payments} onChange={load} />}
      </section>
    </>
  );
}

/* ---------- the first call ---------- */

/**
 * Shown until the account manager records that they have spoken to the patient. Recording it opens
 * the patient's whole panel and lets a case be opened.
 */
function ContactGate({ patient, onChange }: { patient: User; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    await attempt(() => confirmContact(patient.id), onChange);
    setBusy(false);
  }
  return (
    <section className="card flex flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:p-6" data-contact-gate>
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="flex items-center gap-2 font-medium">
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
          هنوز تماس با {displayName(patient)} ثبت نشده است
        </h2>
        <p className="mt-1 text-sm leading-7 text-muted">بیمار تا ثبت تماس فقط صفحهٔ خانه، پیام‌ها و حساب خود را می‌بیند و زمان‌سنج انتظار او ادامه دارد. پس از صحبت با بیمار، تماس را ثبت کنید تا پنل او کامل باز شود و بتوانید مشاوره ثبت کنید.</p>
      </div>
      <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={busy} onClick={confirm}>
        <PhoneCall size={18} />
        تماس گرفته شد
      </button>
    </section>
  );
}

/* ---------- cases ---------- */

function CasesTab({ patient, cases, appointments, doctors, referrals, plans, onChange }: { patient: User; cases: Case[]; appointments: Appointment[]; doctors: User[]; referrals: Referral[]; plans: TreatmentPlan[]; onChange: () => void }) {
  const [creating, setCreating] = useState(false);
  // which case has its team or booking panel open
  const [open, setOpen] = useState<{ id: string; panel: "team" | "booking" } | null>(null);

  if (creating)
    return (
      <div className="card p-5 sm:p-7">
        <h2 className="mb-6 text-lg font-semibold">مشاورهٔ جدید برای {patient.firstName}</h2>
        <CaseWizard
          patient={patient}
          doctors={doctors}
          onCancel={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            onChange();
          }}
        />
      </div>
    );

  async function setClosed(c: Case, closed: boolean) {
    if (closed && !window.confirm(`مشاورهٔ «${c.title}» بسته می‌شود: دیگر نوبت، ارجاع یا طرح درمانی در آن ثبت نمی‌شود و بیمار و پزشکان از آن باخبر می‌شوند. هر زمان بخواهید می‌توانید آن را بازگشایی کنید. ادامه می‌دهید؟`)) return;
    setOpen(null);
    await attempt(() => setCaseClosed(c.id, closed), onChange);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">مشاوره‌ها</h2>
        <button type="button" className="btn btn-primary ms-auto !py-2.5 text-sm" disabled={!patient.contactedAt} title={patient.contactedAt ? undefined : "ابتدا تماس با بیمار را ثبت کنید"} onClick={() => setCreating(true)}>
          <Plus size={18} />
          مشاورهٔ جدید
        </button>
      </div>
      {cases.length === 0 ? (
        <div className="card mt-4">
          <EmptyState icon={FolderOpen} title="هنوز مشاوره‌ای ثبت نشده است" text={patient.contactedAt ? "مشکلات بیمار را در یک مشاورهٔ جدید ثبت کنید و پزشک مشاوره را انتخاب کنید." : "پس از ثبت تماس با بیمار می‌توانید اولین مشاوره را ثبت کنید."} />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {cases.map((c) => (
            <div key={c.id}>
              <CaseCard c={c} appointments={appointments} doctors={doctors} plans={plans}>
                {c.closedAt ? (
                  <button type="button" className="btn btn-quiet !py-2 text-sm" onClick={() => setClosed(c, false)}>
                    <FolderOpen size={16} />
                    بازگشایی مشاوره
                  </button>
                ) : (
                  <>
                <button type="button" className="btn btn-quiet !py-2 text-sm" aria-expanded={open?.id === c.id && open.panel === "team"} onClick={() => setOpen(open?.id === c.id && open.panel === "team" ? null : { id: c.id, panel: "team" })}>
                  <UserPlus size={16} />
                  پزشک مشاور
                </button>
                <button type="button" className="btn btn-quiet !py-2 text-sm" aria-expanded={open?.id === c.id && open.panel === "booking"} onClick={() => setOpen(open?.id === c.id && open.panel === "booking" ? null : { id: c.id, panel: "booking" })}>
                  <CalendarClock size={16} />
                  رزرو نوبت
                </button>
                <button type="button" className="btn btn-quiet !py-2 text-sm sm:ms-auto" onClick={() => setClosed(c, true)}>
                  <FolderCheck size={16} />
                  بستن مشاوره
                </button>
                  </>
                )}
              </CaseCard>
              {open?.id === c.id && (
                <div className="fade mx-2 rounded-b-xl border border-t-0 border-line bg-white p-5">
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
                  <p className="mb-2 text-sm font-medium text-muted">ارجاع‌های این مشاوره</p>
                  <ReferralList referrals={referrals.filter((r) => r.caseId === c.id)} doctors={doctors} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {appointments.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold">نوبت‌ها</h2>
          <div className="card mt-3 px-5 sm:px-6">
            <AppointmentList appointments={[...appointments].reverse()} doctors={doctors} cases={cases} onChange={onChange} />
          </div>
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
    <div className="space-y-4" data-team-editor>
      <p className="text-sm leading-7 text-muted">پزشک مشاور به پرونده و تاریخچهٔ کامل بیمار دسترسی دارد. پزشک اصلی تشخیص و طرح درمان را می‌نویسد.</p>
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
        ذخیرهٔ پزشکان مشاوره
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
  const value = Number(amountDigits(amount));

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
    await attempt(() => removePayment(p.id), onChange);
  }

  return (
    <>
      <h2 className="text-lg font-semibold">پرداخت‌ها</h2>
      <p className="mt-1 text-sm text-muted">پرداخت در برنامه انجام نمی‌شود؛ مبالغ دریافت‌شده را اینجا ثبت کنید تا بیمار در حساب خود ببیند.</p>
      <form onSubmit={submit} noValidate className="mt-4 grid gap-3 rounded-xl border border-line bg-canvas p-4 sm:grid-cols-[1fr_1.4fr_auto_auto] sm:items-end">
        <label className="block text-sm font-medium">
          مبلغ (تومان)
          <input className="field mt-2 text-end tabular-nums" dir="ltr" inputMode="numeric" value={value ? formatAmount(value) : ""} onChange={(e) => setAmount(e.target.value)} placeholder="۳۵۰٬۰۰۰" />
        </label>
        <label className="block text-sm font-medium">
          بابت
          <input className="field mt-2" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="مثلاً: هزینهٔ مشاوره" />
        </label>
        <label className="block text-sm font-medium">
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
