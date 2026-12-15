"use client";

import { useState } from "react";
import { ArrowLeft, CornerDownLeft } from "lucide-react";
import { ApiError, REFERRAL_STATUS_LABEL, createReferral, displayName, referralStatus, replyReferral, type Case, type Referral, type User } from "@/lib/api";
import { formatJalali } from "@/lib/format";
import Spinner from "@/components/Spinner";

// A referral is a doctor's question to a colleague about a case, in plain words, and the colleague's
// answer in plain words. Nobody accepts anything: the colleague is a consulting doctor of the case
// from the moment the referral is sent. It is shown the same way to everyone; only the colleague
// it was sent to can answer.

/** The colleague writes their answer. */
export function ReplyForm({ referral, onDone }: { referral: Referral; onDone: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await replyReferral(referral.id, text);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ثبت پاسخ انجام نشد.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="mt-3 border-t border-line pt-3" data-reply-form>
      <label className="block text-sm font-semibold">
        پاسخ شما
        <textarea className="field mt-2 min-h-20 bg-white" value={text} onChange={(e) => setText(e.target.value)} placeholder="نظر خود را به زبان ساده بنویسید." />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary mt-3 !px-4 !py-2 text-sm" disabled={busy || !text.trim()}>
        <CornerDownLeft size={16} />
        {busy && <Spinner />}{busy ? "در حال ثبت…" : "ارسال پاسخ"}
      </button>
    </form>
  );
}

interface ListProps {
  referrals: Referral[];
  doctors: User[];
  /** the signed-in doctor: a referral sent to them and still waiting gets the answer form */
  viewerId?: string;
  onChange?: () => void;
}

export function ReferralList({ referrals, doctors, viewerId, onChange }: ListProps) {
  const name = (id: string) => displayName(doctors.find((d) => d.id === id));
  return (
    <ul className="space-y-3" data-referrals>
      {referrals.map((r) => {
        const status = referralStatus(r);
        const to = doctors.find((d) => d.id === r.toDoctorId);
        return (
          <li key={r.id} className="rise rounded-2xl border border-line bg-canvas p-4 text-sm">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold">{name(r.fromDoctorId)}</span>
              <ArrowLeft size={15} className="text-faint" aria-label="ارجاع به" />
              <span className="font-bold">{name(r.toDoctorId)}</span>
              {to?.specialty && <span className="text-muted">{to.specialty}</span>}
              <span className={`mr-auto rounded-full px-2.5 py-1 text-xs font-semibold ${status === "answered" ? "bg-emerald-50 text-emerald-700" : "bg-note text-note-ink"}`}>{REFERRAL_STATUS_LABEL[status]}</span>
            </div>
            <p className="mt-2 whitespace-pre-line leading-7">{r.note}</p>
            <p className="mt-1 text-xs text-muted">{formatJalali(r.createdAt)}</p>
            {r.reply && (
              <div className="mt-3 rounded-xl bg-white px-4 py-3 ring-1 ring-line">
                <p className="text-xs font-semibold text-brand-700">
                  پاسخ {name(r.toDoctorId)}
                  {r.repliedAt && <span className="font-normal text-muted">، {formatJalali(r.repliedAt)}</span>}
                </p>
                <p className="mt-1 whitespace-pre-line leading-7">{r.reply}</p>
              </div>
            )}
            {status === "waiting" && viewerId === r.toDoctorId && onChange && <ReplyForm referral={r} onDone={onChange} />}
          </li>
        );
      })}
    </ul>
  );
}

interface FormProps {
  c: Case;
  doctors: User[];
  /** the doctor who is asking */
  viewerId: string;
  onDone: () => void;
  onCancel: () => void;
}

/** A doctor on the case asks a colleague about it in plain words. */
export function ReferralForm({ c, doctors, viewerId, onDone, onCancel }: FormProps) {
  const others = doctors.filter((d) => d.id !== viewerId && !d.disabledAt);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await createReferral({ caseId: c.id, toDoctorId: to, note });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ثبت ارجاع انجام نشد.");
      setBusy(false);
    }
  }

  if (others.length === 0) return <p className="text-sm text-muted">پزشک دیگری در کلینیک فعال نیست.</p>;

  return (
    <div className="fade space-y-5" data-referral-form>
      <div>
        <p className="text-sm font-semibold">همکار</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {others.map((d) => (
            <button key={d.id} type="button" aria-pressed={d.id === to} onClick={() => setTo(d.id)} className={`rounded-xl border-[1.5px] bg-white px-4 py-2 text-right text-sm transition-colors ${d.id === to ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
              <span className="block font-bold">{displayName(d)}</span>
              <span className="block text-xs text-muted">
                {d.specialty}
                {c.doctorIds.includes(d.id) && "، پزشک مشاور در این مشاوره"}
              </span>
            </button>
          ))}
        </div>
      </div>

      <label className="block text-sm font-semibold">
        متن ارجاع
        <textarea className="field mt-2 min-h-24 bg-white" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: آیا دندان ۴۶ قابل نگهداری است یا باید کشیده شود؟" />
      </label>
      <p className="text-xs leading-6 text-muted">نیازی به پذیرش نیست: همکار شما بلافاصله پزشک مشاور در این مشاوره می‌شود، به پرونده و تاریخچهٔ کامل بیمار دسترسی پیدا می‌کند و پاسخ خود را به‌صورت متن می‌نویسد.</p>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" disabled={!to || !note.trim() || busy} onClick={submit}>
          {busy && <Spinner />}{busy ? "در حال ثبت…" : "ارسال ارجاع"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          انصراف
        </button>
      </div>
    </div>
  );
}
