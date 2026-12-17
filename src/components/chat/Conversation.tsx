"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, FileText, Paperclip, SendHorizontal, X } from "lucide-react";
import { announceChatChange, usePolling } from "@/components/chat/useUnread";
import { isPicture, openFile, useObjectUrl } from "@/components/records";
import { ApiError, MAX_MESSAGE_LENGTH, getThread, markThreadRead, sendMessage, type ChatMessage, type MediaFile, type Thread } from "@/lib/api";
import { MAX_FILE_BYTES } from "@/lib/case-meta";
import { JALALI_MONTHS, formatFileSize, formatTime, isoDay, jalaliParts, toFa } from "@/lib/format";

/** «امروز», «دیروز» or the Jalali date */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  if (isoDay(d) === isoDay(today)) return "امروز";
  if (isoDay(d) === isoDay(new Date(today.getTime() - 86_400_000))) return "دیروز";
  const j = jalaliParts(d);
  return `${toFa(j.jd)} ${JALALI_MONTHS[j.jm - 1]}${j.jy === jalaliParts(today).jy ? "" : ` ${toFa(j.jy)}`}`;
}

interface Props {
  patientId: string;
  peer: string;
  /** where the back arrow leads on a phone */
  backHref: string;
}

/** One conversation: its messages, and a box to write in for those who take part. */
export default function Conversation({ patientId, peer, backHref }: Props) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [missing, setMissing] = useState(false);
  const pane = useRef<HTMLDivElement>(null);
  const lastSeen = useRef<string | null>(null);

  const load = useCallback(() => {
    getThread(patientId, peer)
      .then(({ thread, messages }) => {
        setThread(thread);
        setMessages((old) => (old.length === messages.length && old[old.length - 1]?.id === messages[messages.length - 1]?.id && old.every((m, i) => (m.file === null) === (messages[i].file === null)) ? old : messages));
        setMissing(false);
        if (thread.unread > 0 && document.visibilityState === "visible") markThreadRead(patientId, peer).then(announceChatChange);
      })
      .catch(() => setMissing(true));
  }, [patientId, peer]);
  usePolling(load, 4);

  // keep the newest message in view: when the conversation opens and whenever a new one arrives
  const newest = messages[messages.length - 1]?.id ?? null;
  useLayoutEffect(() => {
    if (!thread || lastSeen.current === newest) return;
    lastSeen.current = newest;
    if (window.matchMedia("(min-width: 1024px)").matches) pane.current?.scrollTo({ top: pane.current.scrollHeight });
    else window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [thread, newest]);

  if (missing)
    return (
      <section className="card grid place-items-center p-10 text-center text-muted lg:h-full">
        <div>
          <p>این گفت‌وگو در دسترس شما نیست.</p>
          <Link href={backHref} className="mt-3 inline-block font-semibold text-brand-600 lg:hidden">
            بازگشت
          </Link>
        </div>
      </section>
    );
  if (!thread) return <section className="card lg:h-full" />;

  // for someone who only reads, the staff member's messages take the place of "mine"
  const ownSide = (m: ChatMessage) => (thread.participant ? m.mine : !m.fromPatient);

  return (
    <section className="card flex min-h-[calc(100dvh-13rem)] flex-col lg:h-full lg:min-h-0 lg:overflow-hidden" data-thread={thread.key}>
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link href={backHref} aria-label="بازگشت" className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-50 lg:hidden">
          <ArrowRight size={18} />
        </Link>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{thread.title.replace(/^دکتر /, "")[0]}</span>
        <div className="min-w-0">
          <h2 className="truncate font-bold leading-6">{thread.title}</h2>
          <p className="truncate text-xs text-muted">{thread.subtitle}</p>
        </div>
        {!thread.participant && (
          <span className="mr-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-note px-2.5 py-1 text-xs font-semibold text-note-ink">
            <Eye size={13} />
            فقط مشاهده
          </span>
        )}
      </header>

      <div ref={pane} className="flex-1 px-3 py-4 sm:px-5 lg:overflow-y-auto" role="log" aria-label={`پیام‌های گفت‌وگو با ${thread.title}`}>
        {thread.participant && <p className="mx-auto mb-4 max-w-sm rounded-xl bg-brand-50 px-3 py-2 text-center text-xs leading-6 text-muted">{thread.visibleTo}</p>}
        {messages.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">{thread.canWrite ? "هنوز پیامی فرستاده نشده است. نخستین پیام را شما بنویسید." : "هنوز پیامی در این گفت‌وگو نیست."}</p>
        ) : (
          <ol className="space-y-1.5">
            {messages.map((m, i) => {
              const before = messages[i - 1];
              const newDay = !before || isoDay(new Date(before.at)) !== isoDay(new Date(m.at));
              const own = ownSide(m);
              // name the sender when it is not obvious: for a reader, and when someone else answered in the staff member's place
              const named = (newDay || before?.senderId !== m.senderId) && !m.mine && (!thread.participant || m.senderId !== thread.counterpartId);
              return (
                <li key={m.id}>
                  {newDay && (
                    <p className="my-3 text-center">
                      <span className="rounded-full bg-canvas px-3 py-1 text-xs font-semibold text-muted ring-1 ring-line">{dayLabel(m.at)}</span>
                    </p>
                  )}
                  <div className={`flex ${own ? "justify-end" : "justify-start"} ${before && before.senderId !== m.senderId && !newDay ? "mt-3" : ""}`}>
                    <div className={`fade max-w-[85%] rounded-2xl px-3.5 py-2 sm:max-w-[70%] ${own ? "rounded-ee-md bg-brand-600 text-white" : "rounded-es-md bg-brand-50 text-ink"}`} data-mine={m.mine || undefined}>
                      {named && <p className={`mb-0.5 text-xs font-bold ${own ? "text-white/90" : "text-brand-700"}`}>{m.sender}</p>}
                      {m.fileId && <Attachment file={m.file ?? null} own={own} />}
                      {m.text && (
                        <p dir="auto" className="whitespace-pre-wrap break-words text-[15px] leading-7">
                          {m.text}
                        </p>
                      )}
                      <p className={`text-left text-[11px] tabular-nums ${own ? "text-white/90" : "text-faint"}`}>{formatTime(m.at)}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {thread.notice && (
        <p className="border-t border-line bg-note px-4 py-2.5 text-center text-sm leading-7 text-note-ink" data-thread-notice>
          {thread.notice}
        </p>
      )}
      {thread.canWrite ? <Composer patientId={patientId} peer={peer} onSent={load} /> : <p className="border-t border-line px-4 py-3.5 text-center text-sm text-muted">{thread.closed}</p>}
    </section>
  );
}

function Attachment({ file, own }: { file: MediaFile | null; own: boolean }) {
  const isImage = !!file && isPicture(file.mime);
  const url = useObjectUrl(file?.id ?? "", isImage);
  if (!file) return <p className={`text-sm italic ${own ? "text-white/90" : "text-muted"}`}>این فایل از مدارک بیمار حذف شده است.</p>;
  if (isImage)
    return (
      <button type="button" onClick={() => openFile(file)} aria-label={`باز کردن ${file.name}`} className="my-1 block overflow-hidden rounded-xl bg-white/20">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="" className="max-h-60 w-auto max-w-full object-cover" /> : <span className="block h-32 w-44" />}
      </button>
    );
  return (
    <button type="button" onClick={() => openFile(file)} className={`my-1 flex max-w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start ${own ? "bg-white/15 hover:bg-white/25" : "bg-white hover:bg-brand-100"}`}>
      <FileText size={22} className="shrink-0" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold" dir="auto">
          {file.name}
        </span>
        <span className={`block text-xs ${own ? "text-white/90" : "text-muted"}`}>{formatFileSize(file.size)}</span>
      </span>
    </button>
  );
}

function Composer({ patientId, peer, onSent }: { patientId: string; peer: string; onSent: () => void }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  // the box grows with the text, up to a few lines
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 3, 144)}px`;
  }, [text]);

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!chosen) return;
    if (chosen.size > MAX_FILE_BYTES) return setError(`حجم «${chosen.name}» بیشتر از ${toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت است.`);
    setError(null);
    setFile(chosen);
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy || (!text.trim() && !file)) return;
    setBusy(true);
    try {
      await sendMessage(patientId, peer, { text, file });
      setText("");
      setFile(null);
      setError(null);
      announceChatChange();
      onSent();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "پیام فرستاده نشد. دوباره تلاش کنید.");
    }
    setBusy(false);
    box.current?.focus();
  }

  return (
    <form onSubmit={submit} className="sticky bottom-[4.25rem] rounded-b-[inherit] border-t border-line bg-white p-3 lg:static">
      {file && (
        <p className="mb-2 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm">
          <Paperclip size={15} className="shrink-0 text-brand-600" />
          <span className="min-w-0 truncate font-semibold" dir="auto">
            {file.name}
          </span>
          <span className="shrink-0 text-xs text-muted">{formatFileSize(file.size)}</span>
          <button type="button" onClick={() => setFile(null)} aria-label="برداشتن فایل" className="mr-auto grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-white hover:text-danger">
            <X size={15} />
          </button>
        </p>
      )}
      {file && <p className="mb-2 px-1 text-xs leading-6 text-muted">فایل در بخش مدارک بیمار هم نگه داشته می‌شود و اکانت منیجر و پزشکان بیمار آن را می‌بینند.</p>}
      {error && (
        <p role="alert" className="mb-2 px-1 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <input ref={picker} type="file" className="hidden" onChange={pick} />
        <button type="button" onClick={() => picker.current?.click()} aria-label="پیوست فایل" title={`پیوست فایل (تا ${toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت)`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-50 hover:text-brand-600">
          <Paperclip size={20} />
        </button>
        <textarea
          ref={box}
          rows={1}
          value={text}
          maxLength={MAX_MESSAGE_LENGTH}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends where there is a keyboard; on a phone it starts a new line
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) submit(e);
          }}
          aria-label="متن پیام"
          placeholder="پیام خود را بنویسید…"
          dir={text ? "auto" : "rtl"}
          className="field min-w-0 flex-1 resize-none !rounded-2xl !py-2.5 leading-7"
        />
        <button type="submit" disabled={busy || (!text.trim() && !file)} aria-label="فرستادن پیام" className="btn btn-primary !h-11 !w-11 shrink-0 !rounded-full !p-0">
          <SendHorizontal size={19} className="-scale-x-100" />
        </button>
      </div>
    </form>
  );
}
