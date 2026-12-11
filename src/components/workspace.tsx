"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Images, MessageCircle, Phone, Upload } from "lucide-react";
import { VIEWS, ageOf, defaultDentition, dentitionOptions } from "@/components/chart-options";
import ToothChart, { ChartHistory, ChartLegend, type ChartView } from "@/components/ToothChart";
import Segmented from "@/components/Segmented";
import { FileGrid } from "@/components/records";
import { attempt } from "@/components/Toast";
import { EmptyState } from "@/components/ui";
import { ApiError, addToothMark, deleteFile, displayName, removeToothMark, uploadFile, type Case, type MediaFile, type User } from "@/lib/api";
import { FILE_KINDS, MAX_FILE_BYTES, type FileKind } from "@/lib/case-meta";
import { ageFromIso, formatJalali, formatMobile, toFa } from "@/lib/format";
import type { ChartDentition } from "@/lib/teeth";
import type { ToothMark } from "@/lib/tooth-states";

// Parts of a patient's file that the consultant and the doctor both work in.

/** Who the patient is, with their number to call. */
export function PatientHeader({ patient, messagesHref }: { patient: User; messagesHref?: string }) {
  const age = patient.birthDate ? ageFromIso(patient.birthDate) : null;
  return (
    <section className="card flex flex-wrap items-center gap-x-5 gap-y-4 p-5 sm:p-6">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-bold text-brand-700">{patient.firstName?.[0]}</span>
      <div className="min-w-0">
        <h1 className="text-xl font-extrabold sm:text-2xl">{displayName(patient)}</h1>
        <p className="text-sm text-muted">
          {!patient.profileCompletedAt && "هنوز ثبت‌نام خود را کامل نکرده است"}
          {patient.gender && (patient.gender === "female" ? "زن" : "مرد")}
          {age !== null && <>، {toFa(age)} ساله</>}
          {patient.birthDate && <>، متولد {formatJalali(patient.birthDate)}</>}
          {patient.nationalId && (
            <>
              ، کد ملی <span dir="ltr">{toFa(patient.nationalId)}</span>
            </>
          )}
        </p>
      </div>
      <div className="mr-auto flex flex-wrap items-center gap-2">
        {messagesHref && (
          <Link href={messagesHref} className="btn border border-line bg-white !py-2.5 text-sm hover:border-brand-300 hover:text-brand-600">
            <MessageCircle size={16} />
            پیام‌ها
          </Link>
        )}
        <a href={`tel:${patient.mobile}`} dir="ltr" className="btn border border-line bg-white !py-2.5 text-sm hover:border-brand-300 hover:text-brand-600">
          <Phone size={16} />
          {formatMobile(patient.mobile)}
        </a>
      </div>
    </section>
  );
}

/* ---------- tooth chart ---------- */

export function ChartTab({ patient, marks, onChange, role }: { patient: User; marks: ToothMark[]; onChange: () => void; role: "consultant" | "doctor" }) {
  const [view, setView] = useState<ChartView>("occlusal");
  const [dentition, setDentition] = useState<ChartDentition>(defaultDentition(patient));
  const [below, setBelow] = useState<"legend" | "history" | null>(null);
  const toggle = (what: "legend" | "history") => setBelow((v) => (v === what ? null : what));
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-extrabold">نمودار دندان</h2>
        <div className="mr-auto flex flex-wrap items-center gap-x-3 gap-y-2">
          {marks.length > 0 && (
            <button type="button" onClick={() => toggle("history")} aria-expanded={below === "history"} className={`rounded-lg px-2 py-1 text-sm font-semibold ${below === "history" ? "bg-brand-50 text-brand-700" : "text-muted hover:text-ink"}`}>
              تاریخچه
            </button>
          )}
          <button type="button" onClick={() => toggle("legend")} aria-expanded={below === "legend"} className={`rounded-lg px-2 py-1 text-sm font-semibold ${below === "legend" ? "bg-brand-50 text-brand-700" : "text-muted hover:text-ink"}`}>
            راهنما
          </button>
          <Segmented label="نوع دندان‌ها" options={dentitionOptions(ageOf(patient))} value={dentition} onChange={setDentition} />
          <Segmented label="نمای نمودار" options={VIEWS} value={view} onChange={setView} />
        </div>
      </div>
      <p className="mb-5 rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-700">دندانی را انتخاب کنید و وضعیت آن را ثبت کنید. هر تغییر بلافاصله در صفحهٔ بیمار دیده می‌شود.</p>
      <ToothChart
        marks={marks}
        dentition={dentition}
        age={ageOf(patient)}
        view={view}
        editor={{
          defaultLayer: role === "doctor" ? "existing" : "reported",
          // a refusal is shown by the form that asked; either way the chart is brought up to date
          onAdd: (input) => addToothMark(patient.id, input).then(onChange, (e) => (onChange(), Promise.reject(e))),
          onRemove: (markId) => attempt(() => removeToothMark(patient.id, markId), onChange).then(() => {}),
        }}
      />
      {below === "legend" && (
        <div className="mt-8 border-t border-line pt-6">
          <ChartLegend />
        </div>
      )}
      {below === "history" && (
        <div className="mt-8 border-t border-line pt-6">
          <h3 className="mb-4 text-sm font-bold">تاریخچهٔ نمودار، از تازه‌ترین</h3>
          <ChartHistory marks={marks} />
        </div>
      )}
    </>
  );
}

/* ---------- media and documents ---------- */

export function FilesTab({ patient, files, cases, onChange }: { patient: User; files: MediaFile[]; cases: Case[]; onChange: () => void }) {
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
    await attempt(() => deleteFile(f.id), onChange);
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
          <input ref={input} id="file-input" type="file" multiple className="peer sr-only" onChange={(e) => upload(e.target.files)} />
          <label htmlFor="file-input" className={`btn btn-primary cursor-pointer !py-2.5 text-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600 ${busy ? "pointer-events-none opacity-50" : ""}`}>
            <Upload size={18} />
            {busy ? "در حال بارگذاری…" : "انتخاب و بارگذاری فایل"}
          </label>
        </div>
        <p className="mt-3 text-xs text-muted">هر نوع فایل تا حجم {toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت. می‌توانید چند فایل را با هم انتخاب کنید.</p>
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

