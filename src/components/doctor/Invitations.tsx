"use client";

import Link from "next/link";
import { FolderOpen } from "lucide-react";
import { ReplyForm } from "@/components/referrals";
import { REFERRAL_STATUS_LABEL, referralStatus, type Invitation } from "@/lib/api";
import { formatJalali, toFa } from "@/lib/format";

/** Referrals colleagues have sent to the signed-in doctor: the question, the patient's file, and the answer. */
export default function Invitations({ invitations, onChange }: { invitations: Invitation[]; onChange: () => void }) {
  return (
    <ul className="space-y-3" data-invitations>
      {invitations.map(({ referral: r, patientName, patientAge, caseTitle, complaint, from }) => {
        const status = referralStatus(r);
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
                  {caseTitle && <>، مشاورهٔ «{caseTitle}»</>}
                </p>
              </div>
              <span className={`mr-auto rounded-full px-2.5 py-1 text-xs font-semibold ${status === "answered" ? "bg-emerald-50 text-emerald-700" : "bg-note text-note-ink"}`}>{REFERRAL_STATUS_LABEL[status]}</span>
            </div>
            {complaint && <p className="mt-2 text-sm leading-7 text-muted">مشکل بیمار: {complaint}</p>}
            <p className="mt-2 whitespace-pre-line rounded-xl bg-brand-50 px-4 py-2.5 text-sm leading-7">{r.note}</p>
            {r.reply && (
              <p className="mt-2 whitespace-pre-line rounded-xl px-4 py-2.5 text-sm leading-7 ring-1 ring-line">
                <span className="block text-xs font-semibold text-brand-700">پاسخ شما</span>
                {r.reply}
              </p>
            )}
            <Link href={`/doctor/patient?id=${r.patientId}`} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-brand-600 hover:underline">
              <FolderOpen size={16} />
              پرونده و تاریخچهٔ بیمار
            </Link>
            {status === "waiting" && <ReplyForm referral={r} onDone={onChange} />}
          </li>
        );
      })}
    </ul>
  );
}
