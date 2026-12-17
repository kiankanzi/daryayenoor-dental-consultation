"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Download, FileText, Pencil, Star, Trash2 } from "lucide-react";
import { CASE_STATUS_LABEL, caseStatus, displayName, getFileBlob, upcoming, type Appointment, type Case, type CaseStatus, type Diagnosis, type MediaFile, type Payment, type Problem, type TreatmentPlan, type User } from "@/lib/api";
import { FILE_KIND_LABEL, SEVERITIES, fileTypeLabel } from "@/lib/case-meta";
import { formatDateTime, formatFileSize, formatJalali, formatToman, toFa } from "@/lib/format";
import { Where } from "@/components/Teeth";
import { STATE_BY_ID } from "@/lib/tooth-states";

// Read views of a patient's records, shared by the patient pages and the staff workspaces.
// Pass the optional action props to make them editable.

// a neutral label with a small dot: amber while the clinic has work to do, plum while it waits on a
// booking or the doctor, green once the patient has what they came for, grey when closed
const STATUS_DOT: Record<CaseStatus, string> = {
  preparing: "bg-amber-500",
  awaiting_booking: "bg-brand-500",
  booked: "bg-emerald-600",
  awaiting_diagnosis: "bg-amber-500",
  awaiting_plan: "bg-brand-500",
  plan_ready: "bg-emerald-600",
  concluded: "bg-emerald-600",
  closed: "bg-faint/50",
};

export function StatusPill({ status }: { status: CaseStatus }) {
  return (
    <span className="tag">
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} aria-hidden="true" />
      {CASE_STATUS_LABEL[status]}
    </span>
  );
}

/** What the patient complains of, as the account manager wrote it down: one line of facts under each problem. */
export function ProblemList({ problems }: { problems: Problem[] }) {
  if (problems.length === 0) return <span className="text-muted">مشکل مشخصی ثبت نشده است</span>;
  return (
    <ol className="space-y-2.5" data-problems>
      {problems.map((p, i) => {
        const severity = SEVERITIES.find(([id]) => id === p.severity)?.[1];
        const facts = [p.duration ? `مدت: ${p.duration}` : "", severity ? `شدت: ${severity}` : ""].filter(Boolean);
        return (
          <li key={p.id} className="flex gap-2.5">
            {problems.length > 1 && <span className="nums w-4 shrink-0 text-faint">{toFa(i + 1)}.</span>}
            <span className="min-w-0">
              {p.tags.length > 0 && (
                <span className="mb-1 flex flex-wrap gap-1.5">
                  {p.tags.map((t) => (
                    <span key={t} className="tag">
                      {t}
                    </span>
                  ))}
                </span>
              )}
              {p.text && <span className="block leading-7">{p.text}</span>}
              <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                <Where teeth={p.teeth} areas={p.areas} empty="محل مشخص نیست" />
                {facts.map((f) => (
                  <span key={f}>{f}</span>
                ))}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The doctor's decision on a case: the summary and what was found where. */
export function DiagnosisView({ diagnosis, doctors }: { diagnosis: Diagnosis; doctors: User[] }) {
  const findings = diagnosis.findings.filter((f) => !f.removedAt);
  return (
    <div data-diagnosis>
      {diagnosis.summary && <p className="whitespace-pre-line leading-7">{diagnosis.summary}</p>}
      {findings.length > 0 && (
        <ul className={`space-y-1.5 ${diagnosis.summary ? "mt-2" : ""}`}>
          {findings.map((f) => (
            <li key={f.id} className="flex gap-2">
              <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATE_BY_ID[f.state]?.color }} aria-hidden="true" />
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-medium">{STATE_BY_ID[f.state]?.label ?? f.state}</span>
                <Where teeth={f.teeth} areas={f.areas} />
                {f.note && <span className="block basis-full text-muted">{f.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {diagnosis.noPlan && (
        <p className="mt-3 flex items-center gap-2 font-medium" data-no-plan>
          <Check size={17} className="shrink-0 text-emerald-600" aria-hidden="true" />
          طرح درمانی لازم نیست؛ مشاوره با همین تشخیص به پایان رسید.
        </p>
      )}
      <p className="mt-1.5 text-[0.8125rem] text-faint">
        {displayName(doctors.find((d) => d.id === diagnosis.doctorId))}، {formatJalali(diagnosis.submittedAt)}
        {diagnosis.updatedAt !== diagnosis.submittedAt && <>، به‌روزشده در {formatJalali(diagnosis.updatedAt)}</>}
      </p>
    </div>
  );
}

export function CaseCard({ c, appointments, doctors, plans, children }: { c: Case; appointments: Appointment[]; doctors: User[]; plans?: TreatmentPlan[]; children?: ReactNode }) {
  const team = c.doctorIds.map((id) => doctors.find((d) => d.id === id)).filter(Boolean) as User[];
  const next = upcoming(appointments).filter((a) => a.caseId === c.id);
  return (
    <article className="card rise p-5 sm:p-6" data-case>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div>
          <h3 className="text-lg font-semibold">{c.title}</h3>
          <p className="text-[0.8125rem] text-faint">
            ثبت در {formatJalali(c.createdAt)} توسط {c.createdBy}
            {c.closedAt && <>، بسته‌شده در {formatJalali(c.closedAt)}</>}
          </p>
        </div>
        <span className="ms-auto">
          <StatusPill status={caseStatus(c, appointments, plans)} />
        </span>
      </div>

      <dl className="mt-5 space-y-3.5 text-[0.9375rem]">
        <Field label={c.problems.length > 1 ? "مشکلات بیمار" : "مشکل بیمار"}>
          <ProblemList problems={c.problems} />
        </Field>
        <Field label="انتظار بیمار">{c.goal.fullCheckup ? "معاینهٔ کامل، بدون درخواست مشخص" : c.goal.text || "مشخص نشده است"}</Field>
        <Field label="پزشکان">
          {team.length === 0 ? (
            <span className="text-muted">هنوز پزشکی تعیین نشده است</span>
          ) : (
            <span className="flex flex-wrap gap-2">
              {team.map((d) => (
                <span key={d.id} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-sm">
                  {d.id === c.leadDoctorId && <Star size={12} className="fill-gold-500 text-gold-600" aria-hidden="true" />}
                  <span className="text-faint">{d.id === c.leadDoctorId ? "پزشک اصلی:" : "پزشک مشاور:"}</span>
                  <span className="font-medium">{displayName(d)}</span>
                  <span className="text-faint">{d.specialty}</span>
                </span>
              ))}
            </span>
          )}
        </Field>
        {c.diagnosis && (
          <Field label="تشخیص پزشک">
            <DiagnosisView diagnosis={c.diagnosis} doctors={doctors} />
          </Field>
        )}
        {next.length > 0 && (
          <Field label="نوبت">
            <span className="space-y-1">
              {next.map((a) => (
                <span key={a.id} className="block font-medium">
                  {formatDateTime(a.start)} با {displayName(doctors.find((d) => d.id === a.doctorId))}
                </span>
              ))}
            </span>
          </Field>
        )}
      </dl>
      {children && <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">{children}</div>}
    </article>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[6.5rem_1fr]">
      <dt className="text-faint">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Loads a stored file and hands back a temporary address for it. */
export function useObjectUrl(fileId: string, enabled: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let made: string | null = null;
    let alive = true;
    getFileBlob(fileId)
      .then((blob) => {
        if (!alive || !blob) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [fileId, enabled]);
  return url;
}

// Only kinds of file that cannot carry a script are shown or opened inside the browser. Everything
// else, SVG drawings and web pages included, is saved to the device: a file someone uploaded must
// never run as a page of the clinic's own site.
const PICTURES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/bmp"]);
/** A photo that can be shown as a small picture. */
export const isPicture = (mime: string) => PICTURES.has(mime);
const opensInBrowser = (mime: string) => isPicture(mime) || mime === "application/pdf";

export async function openFile(f: MediaFile) {
  const blob = await getFileBlob(f.id).catch(() => null);
  if (!blob) return;
  const previewable = opensInBrowser(f.mime);
  const url = URL.createObjectURL(new Blob([blob], { type: previewable ? f.mime : "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  if (previewable) a.target = "_blank";
  else a.download = f.name;
  a.rel = "noopener";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function FileTile({ f, onDelete, onEdit, caseTitle }: { f: MediaFile; onDelete?: (f: MediaFile) => void; onEdit?: (f: MediaFile) => void; caseTitle?: string }) {
  const isImage = isPicture(f.mime);
  const url = useObjectUrl(f.id, isImage);
  const exact = fileTypeLabel(f.kind, f.type);
  return (
    <li className="rise group overflow-hidden rounded-2xl border border-line bg-white" data-file={f.id}>
      <button type="button" onClick={() => openFile(f)} className="relative block aspect-[4/3] w-full bg-raised" aria-label={`باز کردن ${f.title ?? f.name}`}>
        {isImage && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center text-faint">{isImage ? <span className="spinner !h-5 !w-5" aria-label="در حال بارگیری" /> : <FileText size={32} />}</span>
        )}
        <span className="absolute start-2 top-2 rounded-md bg-white/95 px-2 text-xs leading-6 text-ink">{exact ?? FILE_KIND_LABEL[f.kind]}</span>
        {!isImage && (
          <span className="absolute bottom-2 end-2 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-muted">
            <Download size={14} />
          </span>
        )}
      </button>
      <div className="flex items-start gap-2 p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-sm font-medium" dir="auto" title={f.name}>
            {f.title ?? f.name}
          </p>
          <p className="text-[0.8125rem] text-faint">
            {f.takenOn ? `تهیه‌شده در ${formatJalali(`${f.takenOn}T12:00:00Z`)}` : formatJalali(f.uploadedAt)}، {formatFileSize(f.size)}
          </p>
          {caseTitle && <p className="truncate text-[0.8125rem] text-muted">مشاوره: {caseTitle}</p>}
          {f.teeth?.length ? (
            <p className="pt-0.5">
              <Where teeth={f.teeth} />
            </p>
          ) : null}
          {f.note && <p className="line-clamp-2 text-[0.8125rem] leading-6 text-ink">{f.note}</p>}
          <p className="truncate text-[0.8125rem] text-faint">بارگذاری: {f.uploadedBy}</p>
        </div>
        {(onEdit || onDelete) && (
          <div className="ms-auto flex shrink-0 flex-col">
            {onEdit && (
              <button type="button" onClick={() => onEdit(f)} aria-label={`ویرایش جزئیات ${f.title ?? f.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-raised hover:text-ink">
                <Pencil size={14} />
              </button>
            )}
            {onDelete && (
              <button type="button" onClick={() => onDelete(f)} aria-label={`حذف ${f.title ?? f.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-raised hover:text-danger">
                <Trash2 size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function FileGrid({ files, onDelete, onEdit, cases }: { files: MediaFile[]; onDelete?: (f: MediaFile) => void; onEdit?: (f: MediaFile) => void; cases?: Case[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {files.map((f) => (
        <FileTile key={f.id} f={f} onDelete={onDelete} onEdit={onEdit} caseTitle={f.caseId ? cases?.find((c) => c.id === f.caseId)?.title : undefined} />
      ))}
    </ul>
  );
}

export function PaymentList({ payments, onRemove }: { payments: Payment[]; onRemove?: (p: Payment) => void }) {
  const total = payments.reduce((s, p) => s + p.amount, 0);
  return (
    <div>
      <ul className="divide-y divide-line">
        {payments.map((p) => (
          <li key={p.id} className="rise flex flex-wrap items-center gap-x-4 gap-y-1 py-3.5">
            <div className="min-w-0">
              <p className="font-medium">{p.description}</p>
              <p className="text-[0.8125rem] text-faint">
                {formatJalali(p.paidAt)}، {p.method}، ثبت توسط {p.recordedBy}
              </p>
            </div>
            <p className="nums ms-auto font-medium">{formatToman(p.amount)}</p>
            {onRemove && (
              <button type="button" onClick={() => onRemove(p)} aria-label="حذف پرداخت" className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-raised hover:text-danger">
                <Trash2 size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t border-line py-4 font-medium">
        <span>جمع پرداخت‌های ثبت‌شده</span>
        <span className="nums">{formatToman(total)}</span>
      </p>
    </div>
  );
}

