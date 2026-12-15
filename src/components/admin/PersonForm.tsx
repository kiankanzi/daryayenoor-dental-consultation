"use client";

import { useState } from "react";
import { ApiError, type Role, type User, type UserInput } from "@/lib/api";
import { amountDigits, formatAmount, formatToman, toEn } from "@/lib/format";
import Spinner from "@/components/Spinner";

interface Props {
  role: Role;
  /** the person being edited; empty when adding */
  person?: User;
  submitLabel: string;
  onSubmit: (input: UserInput) => Promise<unknown>;
  onCancel: () => void;
}

/** Name and mobile number of a person; for a doctor also the specialty and the consultation fee. */
export default function PersonForm({ role, person, submitLabel, onSubmit, onCancel }: Props) {
  const [firstName, setFirstName] = useState(person?.firstName ?? "");
  const [lastName, setLastName] = useState(person?.lastName ?? "");
  const [mobile, setMobile] = useState(person?.mobile ?? "");
  const [specialty, setSpecialty] = useState(person?.specialty ?? "");
  const [fee, setFee] = useState(person?.fee !== undefined ? String(person.fee) : "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const feeDigits = amountDigits(fee);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ firstName, lastName, mobile: toEn(mobile), specialty, fee: feeDigits === "" ? undefined : Number(feeDigits) });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ذخیره انجام نشد.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="fade rounded-2xl border border-line bg-canvas p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-semibold">
          نام
          <input className="field mt-2" name="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoFocus />
        </label>
        <label className="block text-sm font-semibold">
          نام خانوادگی
          <input className="field mt-2" name="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold">
          شماره موبایل
          <input className="field mt-2 text-left tracking-wider" name="mobile" dir="ltr" type="tel" inputMode="numeric" placeholder="۰۹۱۲۳۴۵۶۷۸۹" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </label>
        {role === "doctor" && (
          <>
            <label className="block text-sm font-semibold sm:col-span-2">
              تخصص
              <input className="field mt-2" name="specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="مثلاً: متخصص ارتودنسی" />
            </label>
            <label className="block text-sm font-semibold">
              هزینهٔ مشاوره (تومان)
              <input className="field mt-2 text-left tabular-nums" name="fee" dir="ltr" inputMode="numeric" value={feeDigits === "" ? "" : formatAmount(Number(feeDigits))} onChange={(e) => setFee(e.target.value)} placeholder="۳۵۰٬۰۰۰" />
            </label>
          </>
        )}
      </div>
      {role === "doctor" && feeDigits !== "" && <p className="mt-2 text-xs text-muted">{formatToman(Number(feeDigits))} برای هر نوبت مشاوره. نوبت‌هایی که قبلاً رزرو شده‌اند با مبلغ قبلی می‌مانند.</p>}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button type="submit" className="btn btn-primary !py-2.5 text-sm" disabled={busy}>
          {busy && <Spinner />}{busy ? "در حال ذخیره…" : submitLabel}
        </button>
        <button type="button" className="btn btn-quiet !py-2.5 text-sm" onClick={onCancel}>
          انصراف
        </button>
      </div>
    </form>
  );
}
