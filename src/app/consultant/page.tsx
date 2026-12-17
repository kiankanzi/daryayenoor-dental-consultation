"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Heart, Inbox, MessageCircle, Phone } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { ApiError, CONSULTANT_PROMISE_MINUTES, DATA_CHANGED, claimPatient, displayName, listDoctors, listQueue, type Queued, type User } from "@/lib/api";
import { ageFromBirthYear, formatMobile, toFa } from "@/lib/format";
import { LoadingList } from "@/components/Loading";

const LIMIT = CONSULTANT_PROMISE_MINUTES * 60;

export default function QueuePage() {
  const router = useRouter();
  const [queue, setQueue] = useState<Queued[] | null>(null);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => listQueue().then(setQueue), []);
  useEffect(() => {
    load();
    listDoctors().then(setDoctors, () => {});
    // new sign-ups arrive while the page is open
    const refresh = setInterval(() => document.visibilityState === "visible" && load(), 5000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    window.addEventListener("storage", load);
    window.addEventListener(DATA_CHANGED, load);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
      window.removeEventListener("storage", load);
      window.removeEventListener(DATA_CHANGED, load);
    };
  }, [load]);

  async function claim(p: User) {
    setBusy(p.id);
    setError(null);
    try {
      await claimPatient(p.id);
      router.push(`/consultant/patient?id=${p.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "پذیرش بیمار انجام نشد.");
      setBusy(null);
      load();
    }
  }

  return (
    <>
      <PageHeader title="صف انتظار" text={`به هر بیمار باید حداکثر تا ${toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه پس از ثبت‌نام تماس گرفته شود.`}>
        {queue && queue.length > 0 && <span className="tag nums text-sm">{toFa(queue.length)} بیمار در صف</span>}
      </PageHeader>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {queue === null ? <LoadingList /> : queue.length === 0 ? (
        <section className="card">
          <EmptyState icon={Inbox} title="بیماری در صف نیست" text="بیماران تازه‌ثبت‌نام‌شده اینجا نمایش داده می‌شوند. این صفحه خودش به‌روز می‌شود." />
        </section>
      ) : (
        <ul className="space-y-4">
          {queue.map((p, i) => {
            const waited = Math.max(0, Math.floor((now - new Date(p.queuedAt ?? p.createdAt).getTime()) / 1000));
            const left = LIMIT - waited;
            const late = left < 0;
            const t = Math.abs(left);
            const clock = `${toFa(String(Math.floor(t / 60)).padStart(2, "0"))}:${toFa(String(t % 60).padStart(2, "0"))}`;
            return (
              <li key={p.id} className="card rise overflow-hidden" style={{ "--i": i } as CSSProperties}>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5 sm:p-6">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-100 text-lg font-semibold text-brand-800">{p.firstName?.[0]}</span>
                  <div className="min-w-0">
                    <p className="text-lg font-medium">{displayName(p)}</p>
                    <p className="text-sm text-muted">
                      {p.gender === "female" ? "زن" : "مرد"}
                      {p.birthYear && <>، {toFa(ageFromBirthYear(p.birthYear))} ساله</>}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem]">
                      <span className="inline-flex items-center gap-1.5 text-muted" data-preferred>
                        <Heart size={13} className={p.preferredDoctorId ? "fill-current text-faint" : "text-faint"} />
                        {p.preferredDoctorId ? `پزشک دلخواه: ${displayName(doctors.find((d) => d.id === p.preferredDoctorId))}` : "پزشک خاصی انتخاب نکرده است"}
                      </span>
                      {p.waitingMessages > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-1.5 font-medium leading-6 text-white" data-waiting-messages>
                          <MessageCircle size={12} />
                          {toFa(p.waitingMessages)} پیام در انتظار
                        </span>
                      )}
                    </p>
                  </div>
                  <a href={`tel:${p.mobile}`} dir="ltr" className="btn btn-line nums !min-h-10 !px-3 text-sm">
                    <Phone size={16} />
                    {formatMobile(p.mobile)}
                  </a>
                  <div className="ms-auto text-end" role="timer">
                    <p dir="ltr" className={`text-2xl font-medium tabular-nums ${late ? "text-danger" : "text-ink"}`}>
                      {clock}
                    </p>
                    <p className={`text-[0.8125rem] ${late ? "font-medium text-danger" : "text-faint"}`}>{late ? "تأخیر در تماس" : "تا پایان مهلت تماس"}</p>
                  </div>
                  <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={busy !== null} onClick={() => claim(p)}>
                    {busy === p.id ? "در حال پذیرش…" : "پذیرش بیمار"}
                  </button>
                </div>
                <span className="block h-1 bg-line">
                  <span className={`block h-full transition-[width] duration-1000 ease-linear ${late ? "bg-danger" : "bg-brand-600"}`} style={{ width: `${Math.min(100, (waited / LIMIT) * 100)}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
