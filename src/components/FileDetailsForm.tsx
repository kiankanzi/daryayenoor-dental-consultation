"use client";

import { useState } from "react";
import LocationPicker from "@/components/LocationPicker";
import type { Case, FileDetails, MediaFile } from "@/lib/api";
import { FILE_KINDS, FILE_TYPES, MAX_FILE_NOTE, MAX_FILE_TITLE, type FileKind } from "@/lib/case-meta";
import { currentJalaliYear, formatFileSize, jalaliMonthLength, jalaliParts, jalaliToIso, toFa } from "@/lib/format";

const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

/** A day in the Persian calendar, as YYYY-MM-DD in the Gregorian one, or empty for "not known". */
function JalaliDateField({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const parts = value ? jalaliParts(new Date(`${value}T12:00:00Z`)) : null;
  const thisYear = currentJalaliYear();
  const set = (jy: number, jm: number, jd: number) => onChange(jalaliToIso(jy, jm, Math.min(jd, jalaliMonthLength(jy, jm)))?.slice(0, 10) ?? "");
  const today = () => {
    const t = jalaliParts(new Date());
    set(t.jy, t.jm, t.jd);
  };
  return (
    <div>
      <p className="text-sm font-semibold">
        تاریخ تهیه <span className="font-normal text-muted">(اختیاری)</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2" data-taken-on>
        {parts ? (
          <>
            <select className="field !w-auto !py-2 text-sm" aria-label="روز" value={parts.jd} onChange={(e) => set(parts.jy, parts.jm, Number(e.target.value))}>
              {Array.from({ length: jalaliMonthLength(parts.jy, parts.jm) }, (_, i) => (
                <option key={i} value={i + 1}>
                  {toFa(i + 1)}
                </option>
              ))}
            </select>
            <select className="field !w-auto !py-2 text-sm" aria-label="ماه" value={parts.jm} onChange={(e) => set(parts.jy, Number(e.target.value), parts.jd)}>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select className="field !w-auto !py-2 text-sm" aria-label="سال" value={parts.jy} onChange={(e) => set(Number(e.target.value), parts.jm, parts.jd)}>
              {Array.from({ length: 30 }, (_, i) => thisYear - i).map((y) => (
                <option key={y} value={y}>
                  {toFa(y)}
                </option>
              ))}
            </select>
            <button type="button" className="text-xs font-semibold text-muted underline underline-offset-4 hover:text-danger" onClick={() => onChange("")}>
              نامشخص
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-quiet !py-2 text-sm" onClick={today}>
              امروز
            </button>
            <button type="button" className="btn btn-quiet !py-2 text-sm" onClick={() => set(thisYear, 1, 1)}>
              انتخاب تاریخ
            </button>
            <span className="text-sm text-muted">نامشخص</span>
          </>
        )}
      </div>
    </div>
  );
}

/** The usual kind for a file, from what it is: pictures are photos, everything else a document. */
export const kindFor = (files: { type: string }[]): FileKind => (files.length && files.every((f) => f.type.startsWith("image/")) ? "photo" : "document");

interface Props {
  /** files about to go up; empty when the details of a file already uploaded are being changed */
  files: File[];
  cases: Case[];
  initial: FileDetails;
  person: { birthYear?: number } | null;
  busy: boolean;
  submitLabel: string;
  onSubmit: (details: FileDetails) => void;
  onCancel: () => void;
}

/**
 * What a file is about, said when it is uploaded on the patient's behalf or later: the consultation
 * it belongs to (or none), its exact kind, a name, the day it was made, the teeth it shows and a note.
 */
export default function FileDetailsForm({ files, cases, initial, person, busy, submitLabel, onSubmit, onCancel }: Props) {
  const [d, setD] = useState<FileDetails>(initial);
  const [withTeeth, setWithTeeth] = useState(!!initial.teeth?.length);
  const set = (change: Partial<FileDetails>) => setD((v) => ({ ...v, ...change }));
  const open = cases.filter((c) => !c.closedAt);
  const closed = cases.filter((c) => c.closedAt);

  return (
    <form
      className="fade space-y-5 rounded-2xl border border-line bg-white p-4 sm:p-5"
      data-file-details
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ ...d, teeth: withTeeth ? d.teeth : [] });
      }}
    >
      {files.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-brand-50/70 px-3 py-2 text-sm">
          {files.map((f) => (
            <li key={f.name + f.size} className="flex justify-between gap-3">
              <span className="truncate font-semibold" dir="auto">
                {f.name}
              </span>
              <span className="shrink-0 text-muted">{formatFileSize(f.size)}</span>
            </li>
          ))}
        </ul>
      )}

      <label className="block text-sm font-semibold">
        مشاورهٔ مرتبط
        <select className="field mt-2" value={d.caseId ?? ""} onChange={(e) => set({ caseId: e.target.value || undefined })} data-field="case">
          <option value="">بدون مشاوره (مربوط به پروندهٔ کلی بیمار)</option>
          {open.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
          {closed.length > 0 && (
            <optgroup label="مشاوره‌های بسته">
              {closed.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>

      <div>
        <p className="text-sm font-semibold">نوع فایل</p>
        <div role="radiogroup" aria-label="نوع فایل" className="mt-2 flex flex-wrap gap-2">
          {FILE_KINDS.map(([id, text]) => (
            <button key={id} type="button" role="radio" aria-checked={id === d.kind} data-kind={id} onClick={() => set({ kind: id, type: undefined })} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${id === d.kind ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:border-brand-300 hover:text-ink"}`}>
              {text}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="نوع دقیق" className="mt-2 flex flex-wrap gap-1.5">
          {FILE_TYPES[d.kind].map(([id, text]) => (
            <button key={id} type="button" role="radio" aria-checked={id === d.type} data-type={id} onClick={() => set({ type: id === d.type ? undefined : id })} className={`rounded-full border px-3 py-1 text-xs transition-colors ${id === d.type ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-line bg-white text-muted hover:border-brand-300"}`}>
              {text}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          عنوان <span className="font-normal text-muted">(اختیاری{files.length > 1 ? "، برای همهٔ این فایل‌ها" : ""})</span>
          <input className="field mt-2" maxLength={MAX_FILE_TITLE} value={d.title ?? ""} onChange={(e) => set({ title: e.target.value })} placeholder={files.length === 1 ? files[0].name : "مثلاً رادیوگرافی پیش از درمان"} data-field="title" />
        </label>
        <JalaliDateField value={d.takenOn ?? ""} onChange={(takenOn) => set({ takenOn: takenOn || undefined })} />
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={withTeeth} onChange={(e) => setWithTeeth(e.target.checked)} className="h-4 w-4 accent-brand-600" />
          مربوط به دندان‌های مشخص
        </label>
        {withTeeth && (
          <div className="mt-3">
            <LocationPicker teeth={d.teeth ?? []} areas={[]} onChange={(next) => set({ teeth: next.teeth })} person={person} withAreas={false} hint="روی دندان‌هایی بزنید که در این فایل دیده می‌شوند." />
          </div>
        )}
      </div>

      <label className="block text-sm font-semibold">
        توضیح <span className="font-normal text-muted">(اختیاری)</span>
        <textarea className="field mt-2 min-h-20" maxLength={MAX_FILE_NOTE} value={d.note ?? ""} onChange={(e) => set({ note: e.target.value })} placeholder="هر نکته‌ای که پزشک باید دربارهٔ این فایل بداند." data-field="note" />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary !py-2.5 text-sm" disabled={busy} data-submit-file>
          {busy && <span className="spinner" aria-hidden="true" />}
          {submitLabel}
        </button>
        <button type="button" className="btn btn-quiet !py-2.5 text-sm" onClick={onCancel} disabled={busy}>
          انصراف
        </button>
      </div>
    </form>
  );
}

/** The details a file was uploaded with, to start editing them. */
export const detailsOf = (f: MediaFile): FileDetails => ({ kind: f.kind, caseId: f.caseId, type: f.type, title: f.title, takenOn: f.takenOn, teeth: f.teeth, note: f.note });
