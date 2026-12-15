"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Images, MessageCircle, Phone, Upload } from "lucide-react";
import ChartPanel from "@/components/ChartPanel";
import { FileGrid } from "@/components/records";
import { attempt } from "@/components/Toast";
import { EmptyState } from "@/components/ui";
import { ApiError, deleteFile, displayName, updateFileDetails, uploadFile, type Case, type FileDetails, type MediaFile, type User } from "@/lib/api";
import FileDetailsForm, { detailsOf, kindFor } from "@/components/FileDetailsForm";
import { MAX_FILE_BYTES } from "@/lib/case-meta";
import { ageFromBirthYear, formatJalali, formatMobile, toFa } from "@/lib/format";
import type { ToothMark } from "@/lib/tooth-states";

// Parts of a patient's file that the account manager and the doctor both work in.

/** Who the patient is, with their number to call. `preferred` is the doctor the patient asked for when signing up. */
export function PatientHeader({ patient, messagesHref, preferred }: { patient: User; messagesHref?: string; preferred?: User }) {
  const age = patient.birthYear ? ageFromBirthYear(patient.birthYear) : null;
  return (
    <section className="card flex flex-wrap items-center gap-x-5 gap-y-4 p-5 sm:p-6">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-bold text-brand-700">{patient.firstName?.[0]}</span>
      <div className="min-w-0">
        <h1 className="text-xl font-extrabold sm:text-2xl">{displayName(patient)}</h1>
        <p className="text-sm text-muted">
          {!patient.profileCompletedAt && "هنوز ثبت‌نام خود را کامل نکرده است"}
          {patient.gender && (patient.gender === "female" ? "زن" : "مرد")}
          {age !== null && <>، {toFa(age)} ساله</>}
          {patient.birthYear && <>، متولد {toFa(patient.birthYear)}</>}
        </p>
        {patient.profileCompletedAt && (
          <p className="mt-0.5 text-sm text-muted" data-preferred>
            {preferred ? (
              <>
                پزشک دلخواه بیمار: <span className="font-semibold text-ink">{displayName(preferred)}</span>
              </>
            ) : (
              "بیمار پزشک خاصی را انتخاب نکرده است"
            )}
            {patient.contactedAt && <>، تماس در {formatJalali(patient.contactedAt)}</>}
          </p>
        )}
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

/** The patient's chart as staff see it. Nobody marks it by hand: it is drawn from the forms. */
export function ChartTab({ patient, marks }: { patient: User; marks: ToothMark[] }) {
  return (
    <>
      <ChartPanel marks={marks} person={patient} heading={<h2 className="text-lg font-extrabold">نمودار دندان</h2>} />
      <p className="mt-6 rounded-xl bg-brand-50 px-4 py-2.5 text-sm leading-7 text-brand-700">نمودار فقط نمایش می‌دهد و از روی فرم‌ها ساخته می‌شود: مشکلاتی که اکانت منیجر ثبت کرده، تشخیص پزشک و درمان‌های طرح درمان. برای تغییر آن، همان فرم را ویرایش کنید.</p>
    </>
  );
}

/* ---------- media and documents ---------- */

export function FilesTab({ patient, files, cases, onChange }: { patient: User; files: MediaFile[]; cases: Case[]; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  // files chosen and waiting for their details, or a file whose details are being changed
  const [pending, setPending] = useState<File[]>([]);
  const [editing, setEditing] = useState<MediaFile | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // a new file usually belongs to the newest consultation still open
  const newest = cases.filter((c) => !c.closedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  function choose(list: FileList | null) {
    if (!list?.length) return;
    setEditing(null);
    setErrors([]);
    setPending(Array.from(list));
    if (input.current) input.current.value = "";
  }

  async function upload(details: FileDetails) {
    setBusy(true);
    const failed: string[] = [];
    for (const file of pending) {
      try {
        await uploadFile(patient.id, file, details);
      } catch (e) {
        failed.push(e instanceof ApiError ? e.message : `بارگذاری «${file.name}» انجام نشد.`);
      }
    }
    setErrors(failed);
    setBusy(false);
    if (failed.length === 0) setPending([]);
    onChange();
  }

  async function save(details: FileDetails) {
    if (!editing) return;
    setBusy(true);
    const ok = await attempt(() => updateFileDetails(editing.id, details), onChange);
    setBusy(false);
    if (ok) setEditing(null);
  }

  async function remove(f: MediaFile) {
    if (!window.confirm(`«${f.title ?? f.name}» حذف می‌شود. ادامه می‌دهید؟`)) return;
    await attempt(() => deleteFile(f.id), onChange);
  }

  return (
    <>
      <h2 className="text-lg font-extrabold">تصاویر و مدارک</h2>
      <div className="mt-4 rounded-2xl border-[1.5px] border-dashed border-brand-200 bg-brand-50/50 p-5">
        {pending.length > 0 ? (
          <>
            <p className="mb-3 font-bold">جزئیات {pending.length > 1 ? `${toFa(pending.length)} فایل` : "فایل"}</p>
            <FileDetailsForm files={pending} cases={cases} initial={{ kind: kindFor(pending), caseId: newest?.id }} person={patient} busy={busy} submitLabel={busy ? "در حال بارگذاری…" : pending.length > 1 ? `بارگذاری ${toFa(pending.length)} فایل` : "بارگذاری فایل"} onSubmit={upload} onCancel={() => setPending([])} />
          </>
        ) : editing ? (
          <>
            <p className="mb-3 font-bold">ویرایش جزئیات «{editing.title ?? editing.name}»</p>
            <FileDetailsForm key={editing.id} files={[]} cases={cases} initial={detailsOf(editing)} person={patient} busy={busy} submitLabel={busy ? "در حال ذخیره…" : "ذخیرهٔ جزئیات"} onSubmit={save} onCancel={() => setEditing(null)} />
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <input ref={input} id="file-input" type="file" multiple className="peer sr-only" onChange={(e) => choose(e.target.files)} />
            <label htmlFor="file-input" className="btn btn-primary cursor-pointer !py-2.5 text-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600">
              <Upload size={18} />
              انتخاب فایل
            </label>
            <p className="text-sm text-muted">پس از انتخاب، مشاورهٔ مرتبط، نوع، تاریخ و توضیح فایل را مشخص می‌کنید.</p>
          </div>
        )}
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
          <FileGrid files={files} cases={cases} onDelete={remove} onEdit={(f) => { setPending([]); setEditing(f); }} />
        </div>
      )}
    </>
  );
}

