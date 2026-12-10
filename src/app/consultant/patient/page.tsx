"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CalendarClock, FolderOpen, Images, Phone, Plus, Upload, UserPlus, Wallet } from "lucide-react";
import ToothChart, { ChartLegend, type ChartView } from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import BookingForm from "@/components/consultant/BookingForm";
import CaseWizard from "@/components/consultant/CaseWizard";
import TeamPicker from "@/components/consultant/TeamPicker";
import { AppointmentList, CaseCard, FileGrid, PaymentList } from "@/components/records";
import { EmptyState } from "@/components/ui";
import {
  ApiError,
  addPayment,
  addToothMark,
  cancelAppointment,
  deleteFile,
  displayName,
  getPatient,
  getToothMarks,
  listAppointments,
  listCases,
  listDoctors,
  listFiles,
  listPayments,
  removePayment,
  removeToothMark,
  setCaseTeam,
  uploadFile,
  type Appointment,
  type Case,
  type MediaFile,
  type Payment,
  type User,
} from "@/lib/api";
import { FILE_KINDS, PAYMENT_METHODS, type FileKind } from "@/lib/case-meta";
import { ageFromIso, formatJalali, formatMobile, formatToman, toEn, toFa } from "@/lib/format";
import type { Dentition } from "@/lib/teeth";
import type { ToothMark } from "@/lib/tooth-states";

const TABS = [
  ["cases", "پرونده‌ها"],
  ["chart", "نمودار دندان"],
  ["files", "مدارک"],
  ["payments", "پرداخت‌ها"],
] as const;
type Tab = (typeof TABS)[number][0];
const VIEWS = [
  ["occlusal", "نمای بالا"],
  ["frontal", "نمای روبه‌رو"],
] as const;
const DENTITIONS = [
  ["permanent", "دائمی"],
  ["primary", "شیری"],
] as const;

export default function PatientWorkspacePage() {
  // the patient is named in the address (?id=…), which is only known in the browser
  return (
    <Suspense fallback={null}>
      <Workspace />
    </Suspense>
  );
}

function Workspace() {
  const id = useSearchParams().get("id") ?? "";
  const [patient, setPatient] = useState<User | null>(null);
  const [missing, setMissing] = useState(false);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [marks, setMarks] = useState<ToothMark[]>([]);
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tab, setTab] = useState<Tab>("cases");

  const load = useCallback(async () => {
    try {
      const p = await getPatient(id);
      const [d, c, a, m, f, pay] = await Promise.all([listDoctors(), listCases(id), listAppointments(id), getToothMarks(id), listFiles(id), listPayments(id)]);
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
  const age = patient.birthDate ? ageFromIso(patient.birthDate) : null;

  return (
    <>
      <Link href="/consultant/patients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-brand-600">
        <ArrowRight size={16} />
        بیماران من
      </Link>

      <section className="card flex flex-wrap items-center gap-x-5 gap-y-4 p-5 sm:p-6">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-bold text-brand-700">{patient.firstName?.[0]}</span>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold sm:text-2xl">{displayName(patient)}</h1>
          <p className="text-sm text-muted">
            {patient.gender === "female" ? "زن" : "مرد"}
            {age !== null && <>، {toFa(age)} ساله</>}
            {patient.birthDate && <>، متولد {formatJalali(patient.birthDate)}</>}
            {patient.nationalId && (
              <>
                ، کد ملی <span dir="ltr">{toFa(patient.nationalId)}</span>
              </>
            )}
          </p>
        </div>
        <a href={`tel:${patient.mobile}`} dir="ltr" className="btn mr-auto border border-line bg-white !py-2.5 text-sm hover:border-brand-300 hover:text-brand-600">
          <Phone size={16} />
          {formatMobile(patient.mobile)}
        </a>
      </section>

      <Segmented label="بخش‌های پروندهٔ بیمار" options={TABS} value={tab} onChange={setTab} className="sm:inline-grid sm:min-w-[30rem]" />

      <section key={tab} className="card fade p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
        {tab === "cases" && <CasesTab patient={patient} cases={cases} appointments={appointments} doctors={doctors} onChange={load} />}
        {tab === "chart" && <ChartTab patient={patient} marks={marks} onChange={load} />}
        {tab === "files" && <FilesTab patient={patient} files={files} cases={cases} onChange={load} />}
        {tab === "payments" && <PaymentsTab patient={patient} payments={payments} onChange={load} />}
      </section>
    </>
  );
}

const defaultDentition = (p: User): Dentition => (p.birthDate && ageFromIso(p.birthDate) < 6 ? "primary" : "permanent");

/* ---------- cases ---------- */

function CasesTab({ patient, cases, appointments, doctors, onChange }: { patient: User; cases: Case[]; appointments: Appointment[]; doctors: User[]; onChange: () => void }) {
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
              <CaseCard c={c} appointments={appointments} doctors={doctors}>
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

/* ---------- tooth chart ---------- */

function ChartTab({ patient, marks, onChange }: { patient: User; marks: ToothMark[]; onChange: () => void }) {
  const [view, setView] = useState<ChartView>("occlusal");
  const [dentition, setDentition] = useState<Dentition>(defaultDentition(patient));
  const [legend, setLegend] = useState(false);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-extrabold">نمودار دندان</h2>
        <div className="mr-auto flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setLegend((v) => !v)} aria-expanded={legend} className={`rounded-lg px-2 py-1 text-sm font-semibold ${legend ? "bg-brand-50 text-brand-700" : "text-muted hover:text-ink"}`}>
            راهنما
          </button>
          <Segmented label="نوع دندان‌ها" options={DENTITIONS} value={dentition} onChange={setDentition} />
          <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
        </div>
      </div>
      <p className="mb-5 rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-700">دندانی را انتخاب کنید و وضعیت آن را ثبت کنید. هر تغییر بلافاصله در صفحهٔ بیمار دیده می‌شود.</p>
      <ToothChart
        marks={marks}
        dentition={dentition}
        view={view}
        editor={{
          onAdd: async (input) => {
            await addToothMark(patient.id, input);
            onChange();
          },
          onRemove: async (markId) => {
            await removeToothMark(patient.id, markId);
            onChange();
          },
        }}
      />
      {legend && (
        <div className="mt-8 border-t border-line pt-6">
          <ChartLegend />
        </div>
      )}
    </>
  );
}

/* ---------- media and documents ---------- */

function FilesTab({ patient, files, cases, onChange }: { patient: User; files: MediaFile[]; cases: Case[]; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<FileKind>("photo");
  const [caseId, setCaseId] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    const failed: string[] = [];
    for (const file of Array.from(list)) {
      try {
        await uploadFile(patient.id, file, kind, caseId || undefined);
      } catch (e) {
        failed.push(e instanceof ApiError ? e.message : `بارگذاری «${file.name}» انجام نشد.`);
      }
    }
    setErrors(failed);
    setBusy(false);
    if (input.current) input.current.value = "";
    onChange();
  }

  async function remove(f: MediaFile) {
    if (!window.confirm(`«${f.name}» حذف می‌شود. ادامه می‌دهید؟`)) return;
    await deleteFile(f.id);
    onChange();
  }

  return (
    <>
      <h2 className="text-lg font-extrabold">تصاویر و مدارک</h2>
      <div className="mt-4 rounded-2xl border-[1.5px] border-dashed border-brand-200 bg-brand-50/50 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <p className="text-sm font-semibold">نوع فایل</p>
            <div role="group" aria-label="نوع فایل" className="mt-2 flex flex-wrap gap-2">
              {FILE_KINDS.map(([id, text]) => (
                <button key={id} type="button" aria-pressed={id === kind} onClick={() => setKind(id)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${id === kind ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:border-brand-300 hover:text-ink"}`}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          {cases.length > 0 && (
            <label className="block text-sm font-semibold">
              پروندهٔ مرتبط
              <select className="field mt-2 !py-2 text-sm" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
                <option value="">بدون پرونده</option>
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <input ref={input} id="file-input" type="file" multiple className="sr-only" onChange={(e) => upload(e.target.files)} />
          <label htmlFor="file-input" className={`btn btn-primary cursor-pointer !py-2.5 text-sm has-[:focus-visible]:outline-2 ${busy ? "pointer-events-none opacity-50" : ""}`}>
            <Upload size={18} />
            {busy ? "در حال بارگذاری…" : "انتخاب و بارگذاری فایل"}
          </label>
        </div>
        <p className="mt-3 text-xs text-muted">هر نوع فایل تا حجم ۱۰ مگابایت. می‌توانید چند فایل را با هم انتخاب کنید.</p>
        {errors.map((e) => (
          <p key={e} role="alert" className="mt-2 text-sm text-danger">
            {e}
          </p>
        ))}
      </div>
      {files.length === 0 ? (
        <EmptyState icon={Images} title="فایلی بارگذاری نشده است" text="عکس‌های دهان و دندان، رادیوگرافی‌ها و مدارک بیمار را اینجا بارگذاری کنید." />
      ) : (
        <div className="mt-5">
          <FileGrid files={files} onDelete={remove} />
        </div>
      )}
    </>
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
