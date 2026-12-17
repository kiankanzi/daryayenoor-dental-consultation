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
          <li key={r.id} className="card rise p-4 sm:p-5">
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
              <div>
                <p className="font-medium">
                  {patientName}
                  {patientAge !== null && <span className="font-normal text-muted">، {toFa(patientAge)} ساله</span>}
                </p>
                <p className="text-sm text-muted">
                  ارجاع از {from}، {formatJalali(r.createdAt)}
                  {caseTitle && <>، مشاورهٔ «{caseTitle}»</>}
                </p>
              </div>
              <span className="tag ms-auto">
                <span className={`h-1.5 w-1.5 rounded-full ${status === "answered" ? "bg-emerald-600" : "bg-amber-500"}`} aria-hidden="true" />
                {REFERRAL_STATUS_LABEL[status]}
              </span>
            </div>
            {complaint && <p className="mt-2 text-sm leading-7 text-muted">مشکل بیمار: {complaint}</p>}
            <p className="mt-3 whitespace-pre-line leading-7">{r.note}</p>
            {r.reply && (
              <div className="mt-3 border-s-2 border-line-strong ps-4">
                <p className="text-sm text-muted">پاسخ شما</p>
                <p className="mt-1 whitespace-pre-line leading-7">{r.reply}</p>
              </div>
            )}
            <Link href={`/doctor/patient?id=${r.patientId}`} className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-ink underline-offset-4 hover:underline">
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
