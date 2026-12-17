"use client";

import { Suspense, useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Eye, MessageCircle } from "lucide-react";
import Conversation, { dayLabel } from "@/components/chat/Conversation";
import { usePolling } from "@/components/chat/useUnread";
import { EmptyState, PageHeader } from "@/components/ui";
import { displayName, getPatient, listThreads, type Thread } from "@/lib/api";
import { formatTime, toFa } from "@/lib/format";

interface Props {
  /** address of this page, e.g. /doctor/messages */
  base: string;
  /** shown when there is no conversation at all */
  empty: { title: string; text: string };
  /** a line under the list, about when conversations open */
  hint?: string;
  /** address of a patient's file, for staff who come here from it */
  patientFile?: (patientId: string) => string;
}

const WIDE = "(min-width: 1024px)";
function useWideScreen(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/**
 * Conversations side by side with the open one on a wide screen; on a phone the list first, then one conversation.
 * `?t=` names the open conversation, `?p=` limits the list to one patient.
 */
export default function Messages(props: Props) {
  return (
    <Suspense>
      <Inner {...props} />
    </Suspense>
  );
}

function Inner({ base, empty, hint, patientFile }: Props) {
  const params = useSearchParams();
  const patientId = params.get("p") ?? undefined;
  const wanted = params.get("t");
  const wide = useWideScreen();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [patientName, setPatientName] = useState("");

  const load = useCallback(() => {
    listThreads(patientId)
      .then(setThreads)
      .catch(() => setThreads([]));
    if (patientId)
      getPatient(patientId)
        .then((p) => setPatientName(displayName(p)))
        .catch(() => {});
  }, [patientId]);
  usePolling(load, 5);

  const href = (key?: string) => {
    const query = new URLSearchParams({ ...(patientId ? { p: patientId } : {}), ...(key ? { t: key } : {}) }).toString();
    return query ? `${base}?${query}` : base;
  };

  if (!threads) return <PageHeader title="پیام‌ها" />;

  // with a single conversation of one patient there is nothing to choose from; a wide screen always shows one
  const only = !!patientId && threads.length === 1;
  const openKey = wanted ?? (wide || only ? threads[0]?.key : undefined);
  const [openPatient, openPeer] = openKey ? openKey.split(":") : [];
  const fileHref = patientId && patientFile ? patientFile(patientId) : undefined;
  const title = patientId && patientName ? `پیام‌های ${patientName}` : "پیام‌ها";

  return (
    <>
      <div className={`space-y-6 ${openKey ? "hidden lg:block" : ""}`}>
        {fileHref && (
          <Link href={fileHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
            <ArrowRight size={16} />
            پروندهٔ بیمار
          </Link>
        )}
        <PageHeader title={title} />
      </div>

      {threads.length === 0 && !openKey ? (
        <section className="card">
          <EmptyState icon={MessageCircle} title={empty.title} text={empty.text} />
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:h-[calc(100dvh-13rem)] lg:min-h-[26rem] lg:grid-cols-[19rem_minmax(0,1fr)]">
          <section className={`card p-2 lg:overflow-y-auto ${openKey ? "hidden lg:block" : ""}`} aria-label="گفت‌وگوها">
            <ul>
              {threads.map((t) => (
                <li key={t.key}>
                  <Link href={href(t.key)} scroll={false} aria-current={t.key === openKey ? "true" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-3 transition-colors ${t.key === openKey ? "bg-raised" : "hover:bg-canvas"}`} data-thread-link={t.key}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800">{t.title.replace(/^دکتر /, "")[0]}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate font-medium">{t.title}</span>
                        {t.last && <span className="ms-auto shrink-0 text-xs text-faint">{dayLabel(t.last.at) === "امروز" ? formatTime(t.last.at) : dayLabel(t.last.at)}</span>}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className={`truncate text-sm ${t.unread ? "font-medium text-ink" : "text-muted"}`}>{t.last ? `${t.last.mine ? "شما: " : ""}${t.last.text}` : t.subtitle}</span>
                        {t.unread > 0 && (
                          <span className="nums ms-auto shrink-0 rounded-md bg-brand-600 px-1.5 text-xs font-medium leading-5 text-white">
                            {toFa(t.unread)}
                            <span className="sr-only"> پیام خوانده‌نشده</span>
                          </span>
                        )}
                        {!t.participant && <Eye size={14} className="ms-auto shrink-0 text-faint" aria-label="فقط مشاهده" />}
                      </span>
                      {t.last && <span className="block truncate text-[0.8125rem] text-faint">{t.subtitle}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {hint && <p className="px-3 pb-2 pt-3 text-[0.8125rem] leading-6 text-faint">{hint}</p>}
          </section>

          {openKey && openPatient && openPeer ? <Conversation key={openKey} patientId={openPatient} peer={openPeer} backHref={only && fileHref ? fileHref : href()} /> : <section className="card hidden lg:block" />}
        </div>
      )}
    </>
  );
}
