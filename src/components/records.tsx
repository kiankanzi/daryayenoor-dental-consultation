"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Download, FileText, Phone, Star, Trash2, Video } from "lucide-react";
import { CASE_STATUS_LABEL, caseStatus, displayName, getFileBlob, upcoming, type Appointment, type Case, type CaseStatus, type MediaFile, type Payment, type TreatmentPlan, type User } from "@/lib/api";
import { FILE_KIND_LABEL, SEVERITIES } from "@/lib/case-meta";
import { formatDateTime, formatFileSize, formatJalali, formatToman, toFa } from "@/lib/format";

// Read views of a patient's records, shared by the patient pages and the consultant workspace.
// Pass the optional action props to make them editable.

const STATUS_STYLE: Record<CaseStatus, string> = {
  preparing: "bg-note text-note-ink",
  awaiting_booking: "bg-brand-50 text-brand-700",
  booked: "bg-emerald-50 text-emerald-700",
  awaiting_plan: "bg-brand-50 text-brand-700",
  plan_ready: "bg-emerald-50 text-emerald-700",
  closed: "bg-line text-muted",
};

export function StatusPill({ status }: { status: CaseStatus }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[status]}`}>{CASE_STATUS_LABEL[status]}</span>;
}

export function CaseCard({ c, appointments, doctors, plans, children }: { c: Case; appointments: Appointment[]; doctors: User[]; plans?: TreatmentPlan[]; children?: ReactNode }) {
  const team = c.doctorIds.map((id) => doctors.find((d) => d.id === id)).filter(Boolean) as User[];
  const next = upcoming(appointments).filter((a) => a.caseId === c.id);
  const severity = SEVERITIES.find(([id]) => id === c.complaint.severity)?.[1];
  return (
    <article className="rise rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div>
          <h3 className="text-lg font-bold">{c.title}</h3>
          <p className="text-xs text-muted">
            ثبت در {formatJalali(c.createdAt)} توسط {c.createdBy}
          </p>
        </div>
        <span className="mr-auto">
          <StatusPill status={caseStatus(c, appointments, plans)} />
        </span>
      </div>

      <dl className="mt-4 space-y-3 text-sm">
        <Field label="مشکل">
          {c.complaint.tags.length > 0 && (
            <span className="mb-1 flex flex-wrap gap-1.5">
              {c.complaint.tags.map((t) => (
                <span key={t} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                  {t}
                </span>
              ))}
            </span>
          )}
          {c.complaint.text && <span className="block leading-7">{c.complaint.text}</span>}
          <span className="block text-muted">
            {[
              c.complaint.teeth.length ? `دندان‌ها: ${c.complaint.teeth.map((f) => toFa(f)).join("، ")}` : c.complaint.unsureTooth ? "دندان مشخص نیست" : "",
              c.complaint.duration ? `مدت: ${c.complaint.duration}` : "",
              severity ? `شدت: ${severity}` : "",
            ]
              .filter(Boolean)
              .join(" | ") || (c.complaint.text || c.complaint.tags.length ? "" : "توضیحی ثبت نشده است")}
          </span>
        </Field>
        <Field label="انتظار بیمار">{c.goal.fullCheckup ? "معاینهٔ کامل، بدون درخواست مشخص" : c.goal.text || "مشخص نشده است"}</Field>
        <Field label="تیم درمان">
          {team.length === 0 ? (
            <span className="text-muted">هنوز پزشکی اضافه نشده است</span>
          ) : (
            <span className="flex flex-wrap gap-2">
              {team.map((d) => (
                <span key={d.id} className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs">
                  {d.id === c.leadDoctorId && <Star size={12} className="fill-brand-600 text-brand-600" aria-label="پزشک اصلی" />}
                  <span className="font-semibold">{displayName(d)}</span>
                  <span className="text-muted">{d.specialty}</span>
                </span>
              ))}
            </span>
          )}
        </Field>
        {next.length > 0 && (
          <Field label="نوبت">
            <span className="space-y-1">
              {next.map((a) => (
                <span key={a.id} className="block font-semibold text-emerald-700">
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
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function AppointmentList({ appointments, doctors, cases, patients, onCancel }: { appointments: Appointment[]; doctors: User[]; cases?: Case[]; patients?: User[]; onCancel?: (a: Appointment) => void }) {
  const now = Date.now();
  return (
    <ul className="divide-y divide-line">
      {appointments.map((a) => {
        const past = new Date(a.start).getTime() < now;
        const cancelled = a.status === "cancelled";
        const done = a.status === "completed";
        const patient = patients?.find((p) => p.id === a.patientId);
        const title = cases?.find((c) => c.id === a.caseId)?.title;
        return (
          <li key={a.id} className={`rise flex flex-wrap items-center gap-x-4 gap-y-2 py-4 ${cancelled ? "opacity-55" : ""}`}>
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${done ? "bg-emerald-50 text-emerald-700" : cancelled || past ? "bg-line text-muted" : "bg-brand-50 text-brand-600"}`}>{a.type === "video" ? <Video size={20} /> : <Phone size={20} />}</span>
            <div className="min-w-0">
              <p className={`font-bold ${cancelled ? "line-through" : ""}`}>{formatDateTime(a.start)}</p>
              <p className="text-sm text-muted">
                {patient && <>{displayName(patient)}، </>}
                {displayName(doctors.find((d) => d.id === a.doctorId))}، {a.type === "video" ? "تماس تصویری" : "تماس صوتی"}
                {title && <>، {title}</>}
              </p>
              <p className="text-xs text-muted">
                هزینهٔ مشاوره: {formatToman(a.fee)}
                {cancelled && <>، لغو شده توسط {a.cancelledBy}</>}
                {done && <span className="font-semibold text-emerald-700">، انجام شد</span>}
              </p>
              {done && a.summary && <p className="mt-1 max-w-prose text-sm leading-7">{a.summary}</p>}
            </div>
            {onCancel && a.status === "booked" && !past && (
              <button type="button" onClick={() => onCancel(a)} className="mr-auto rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:bg-brand-50 hover:text-danger">
                لغو نوبت
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Loads a stored file and hands back a temporary address for it. */
export function useObjectUrl(fileId: string, enabled: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let made: string | null = null;
    let alive = true;
    getFileBlob(fileId).then((blob) => {
      if (!alive || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [fileId, enabled]);
  return url;
}

export async function openFile(f: MediaFile) {
  const blob = await getFileBlob(f.id);
  if (!blob) return;
  const url = URL.createObjectURL(new Blob([blob], { type: f.mime }));
  const previewable = f.mime.startsWith("image/") || f.mime === "application/pdf";
  const a = document.createElement("a");
  a.href = url;
  if (previewable) a.target = "_blank";
  else a.download = f.name;
  a.rel = "noopener";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function FileTile({ f, onDelete }: { f: MediaFile; onDelete?: (f: MediaFile) => void }) {
  const isImage = f.mime.startsWith("image/");
  const url = useObjectUrl(f.id, isImage);
  return (
    <li className="rise group overflow-hidden rounded-2xl border border-line bg-white">
      <button type="button" onClick={() => openFile(f)} className="relative block aspect-[4/3] w-full bg-brand-50" aria-label={`باز کردن ${f.name}`}>
        {isImage && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <span className="grid h-full w-full place-items-center text-brand-300">{isImage ? null : <FileText size={36} />}</span>
        )}
        <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{FILE_KIND_LABEL[f.kind]}</span>
        {!isImage && (
          <span className="absolute bottom-2 left-2 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-muted">
            <Download size={14} />
          </span>
        )}
      </button>
      <div className="flex items-start gap-2 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" dir="auto" title={f.name}>
            {f.name}
          </p>
          <p className="text-xs text-muted">
            {formatFileSize(f.size)}، {formatJalali(f.uploadedAt)}
          </p>
          <p className="truncate text-xs text-muted">بارگذاری: {f.uploadedBy}</p>
        </div>
        {onDelete && (
          <button type="button" onClick={() => onDelete(f)} aria-label={`حذف ${f.name}`} className="mr-auto grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint hover:bg-brand-50 hover:text-danger">
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </li>
  );
}

export function FileGrid({ files, onDelete }: { files: MediaFile[]; onDelete?: (f: MediaFile) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {files.map((f) => (
        <FileTile key={f.id} f={f} onDelete={onDelete} />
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
              <p className="font-semibold">{p.description}</p>
              <p className="text-xs text-muted">
                {formatJalali(p.paidAt)}، {p.method}، ثبت توسط {p.recordedBy}
              </p>
            </div>
            <p className="mr-auto font-bold tabular-nums">{formatToman(p.amount)}</p>
            {onRemove && (
              <button type="button" onClick={() => onRemove(p)} aria-label="حذف پرداخت" className="grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-brand-50 hover:text-danger">
                <Trash2 size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between border-t border-line pt-4 font-bold">
        <span>جمع پرداخت‌های ثبت‌شده</span>
        <span className="tabular-nums text-brand-700">{formatToman(total)}</span>
      </p>
    </div>
  );
}

