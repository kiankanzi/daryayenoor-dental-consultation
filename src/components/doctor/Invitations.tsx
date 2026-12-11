"use client";

import { Check, X } from "lucide-react";
import { attempt } from "@/components/Toast";
import { answerReferral, referralStatus, type Invitation } from "@/lib/api";
import { formatJalali, toFa } from "@/lib/format";

/** Referrals colleagues have sent to the signed-in doctor. */
export default function Invitations({ invitations, onChange }: { invitations: Invitation[]; onChange: () => void }) {
  async function answer(id: string, accept: boolean) {
    if (!accept && !window.confirm("این ارجاع را رد می‌کنید؟")) return;
    await attempt(() => answerReferral(id, accept), onChange);
  }
  return (
    <ul className="space-y-3">
      {invitations.map(({ referral: r, patientName, patientAge, caseTitle, complaint, from }) => {
        const status = referralStatus(r);
        const mine = status === "pending" && r.colleague === "pending";
        return (
          <li key={r.id} className="rise rounded-2xl border border-line p-4 sm:p-5">
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
              <div>
                <p className="font-bold">
                  {patientName}
                  {patientAge !== null && <span className="font-normal text-muted">، {toFa(patientAge)} ساله</span>}
                </p>
                <p className="text-sm text-muted">
                  ارجاع از {from}، {formatJalali(r.createdAt)}
                  {caseTitle && <>، پروندهٔ «{caseTitle}»</>}
                </p>
              </div>
              {!mine && (
                <span className={`mr-auto rounded-full px-2.5 py-1 text-xs font-semibold ${status === "active" ? "bg-emerald-50 text-emerald-700" : status === "pending" ? "bg-note text-note-ink" : "bg-line text-muted"}`}>
                  {status === "active" ? "به پرونده اضافه شدید" : status === "closed" ? "بررسی پایان یافت" : status === "pending" ? "در انتظار پذیرش بیمار" : r.colleague === "declined" ? "رد کردید" : "بیمار نپذیرفت"}
                </span>
              )}
            </div>
            {complaint && <p className="mt-2 text-sm leading-7 text-muted">مشکل بیمار: {complaint}</p>}
            {r.teeth.length > 0 && <p className="mt-1 text-sm text-muted">دندان‌های مشخص‌شده: {r.teeth.map((t) => toFa(t)).join("، ")}</p>}
            {r.note && <p className="mt-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm leading-7">{r.note}</p>}
            {mine && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" onClick={() => answer(r.id, true)}>
                  <Check size={16} />
                  می‌پذیرم
                </button>
                <button type="button" className="btn btn-quiet !px-4 !py-2 text-sm" onClick={() => answer(r.id, false)}>
                  <X size={16} />
                  نمی‌پذیرم
                </button>
                <p className="text-xs text-muted">پس از پذیرش شما و بیمار، پروندهٔ بیمار در فهرست بیماران شما قرار می‌گیرد.</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
