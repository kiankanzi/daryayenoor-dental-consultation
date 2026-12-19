"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Mic, MicOff, Phone, PhoneOff, ShieldCheck, Video, VideoOff } from "lucide-react";
import { useNow } from "@/components/appointments";
import { usePolling } from "@/components/chat/useUnread";
import { useArea, useSession } from "@/components/SessionProvider";
import { errorText } from "@/components/Toast";
import { PHASE_LABEL, PHONE_CALL_NOTE, appointmentPhase, getCall, joinCall, stayAwake, type Appointment } from "@/lib/api";
import { CALL_OPENS_MINUTES_BEFORE, LATE_WINDOW_MINUTES, SLOT_MINUTES } from "@/lib/case-meta";
import { formatDateTime, toFa } from "@/lib/format";
import { Loading } from "@/components/Loading";

export default function CallPage() {
  const ready = useArea("patient", "doctor");
  if (!ready) return <Loading full />;
  // the appointment is named in the address (?id=…), which is only known in the browser
  return (
    <Suspense fallback={null}>
      <Room />
    </Suspense>
  );
}

interface Info {
  appointment: Appointment;
  other: string;
  otherRole: string;
  side: "patient" | "doctor";
}

const clock = (seconds: number) => `${toFa(String(Math.floor(seconds / 60)).padStart(2, "0"))}:${toFa(String(seconds % 60).padStart(2, "0"))}`;

function Room() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const demo = params.get("demo") === "1";
  const { user } = useSession();
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [enteredAt, setEnteredAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const now = useNow(1);
  const preview = useRef<HTMLVideoElement>(null);

  const load = useCallback(() => {
    getCall(id)
      .then(setInfo)
      .catch((e) => setMissing(errorText(e, "این نوبت پیدا نشد.")));
  }, [id]);
  usePolling(load, 3);
  // someone waiting for the other side touches nothing, and must still see them arrive
  useEffect(() => stayAwake(), []);

  // the camera and microphone are released when the page is left
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => {
    if (preview.current && stream) preview.current.srcObject = stream;
  }, [stream, enteredAt, cameraOff]);

  const home = user?.role === "doctor" ? "/doctor/appointments" : "/cases";

  if (missing)
    return (
      <Frame>
        <div className="m-auto max-w-sm text-center">
          <p className="text-lg font-semibold">{missing}</p>
          <Link href={home} className="btn mt-6 bg-white/10 text-white hover:bg-white/20">
            بازگشت به نوبت‌ها
          </Link>
        </div>
      </Frame>
    );
  if (!info) return <Frame />;

  const a = info.appointment;
  const video = a.type === "video";
  // a phone call has no room: the doctor rings the patient's own number
  if (!video)
    return (
      <Frame>
        <div className="m-auto max-w-sm px-5 text-center" data-phone-call>
          <Phone size={28} className="mx-auto text-white/70" />
          <p className="mt-4 text-lg font-semibold">این نوبت تماس تلفنی است</p>
          <p className="mt-2 leading-8 text-white/80">
            {formatDateTime(a.start)}. {info.side === "patient" ? PHONE_CALL_NOTE : "در زمان نوبت با شمارهٔ موبایل بیمار تماس بگیرید؛ شماره در پروندهٔ بیمار است."}
          </p>
          <Link href={home} className="btn mt-6 bg-white/10 text-white hover:bg-white/20">
            بازگشت به نوبت‌ها
          </Link>
        </div>
      </Frame>
    );
  const phase = appointmentPhase(a, now);
  const otherIn = !!a.joined?.[info.side === "patient" ? "doctor" : "patient"];
  const start = new Date(a.start).getTime();
  const untilOpen = Math.max(0, Math.ceil((start - CALL_OPENS_MINUTES_BEFORE * 60_000 - now) / 1000));
  const canEnter = phase === "open" || (demo && phase === "upcoming") || (phase === "held" && !!a.joined?.[info.side]);

  async function enter() {
    setError(null);
    try {
      await joinCall(id, { demo: demo && phase === "upcoming" });
    } catch (e) {
      setError(errorText(e, "ورود به اتاق انجام نشد."));
      return;
    }
    setEnteredAt(Date.now());
    load();
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ audio: true, video }));
    } catch {
      setMediaError(true);
    }
  }

  function leave() {
    stream?.getTracks().forEach((t) => t.stop());
    router.replace(home);
  }
  function toggleMic() {
    stream?.getAudioTracks().forEach((t) => (t.enabled = muted));
    setMuted(!muted);
  }
  function toggleCamera() {
    stream?.getVideoTracks().forEach((t) => (t.enabled = cameraOff));
    setCameraOff(!cameraOff);
  }

  const header = (
    <header className="flex items-center gap-3 px-4 py-4 sm:px-8">
      <button type="button" onClick={leave} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="خروج از اتاق تماس">
        <ArrowRight size={18} />
      </button>
      <div className="min-w-0">
        <p className="truncate font-medium leading-6">{info.other}</p>
        <p className="truncate text-[0.8125rem] text-white/65">
          {info.otherRole}، {formatDateTime(a.start)}
        </p>
      </div>
      {enteredAt && (
        <p className="mr-auto rounded-full bg-white/10 px-3 py-1 text-sm tabular-nums" dir="ltr" role="timer" aria-label="مدت حضور در اتاق">
          {clock(Math.max(0, Math.floor((now - enteredAt) / 1000)))}
        </p>
      )}
    </header>
  );

  if (!enteredAt)
    return (
      <Frame>
        {header}
        <div className="m-auto w-full max-w-md px-5 pb-10 text-center">
          <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-white/10 text-4xl font-medium">{info.other.replace(/^دکتر\s+/, "")[0]}</span>
          <h1 className="mt-5 text-2xl font-semibold">تماس تصویری با {info.other}</h1>
          <p className="mt-2 text-white/70">
            {formatDateTime(a.start)}، {toFa(SLOT_MINUTES)} دقیقه
          </p>
          <p className="mt-4 inline-block rounded-md bg-white/10 px-2 text-[0.8125rem] leading-6">{PHASE_LABEL[phase]}</p>

          {phase === "upcoming" && !demo && (
            <p className="mt-5 leading-8 text-white/80">
              اتاق تماس {toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از زمان نوبت باز می‌شود
              {untilOpen < 3600 && (
                <>
                  : <span dir="ltr" className="font-semibold tabular-nums">{clock(untilOpen)}</span> دیگر
                </>
              )}
              .
            </p>
          )}
          {phase === "upcoming" && demo && <p className="mt-5 rounded-xl bg-white/10 px-4 py-3 text-sm leading-7 text-white/85">پیش‌نمایش اتاق: {video ? "دوربین و میکروفون" : "میکروفون"} خود را امتحان کنید. اتاق تماس از {toFa(CALL_OPENS_MINUTES_BEFORE)} دقیقه پیش از زمان نوبت باز می‌شود.</p>}
          {phase === "missed" && <p className="mt-5 leading-8 text-white/80">مهلت {toFa(LATE_WINDOW_MINUTES)} دقیقه‌ای ورود به این تماس گذشته است. برای نوبت تازه با اکانت منیجر کلینیک هماهنگ کنید.</p>}
          {phase === "completed" && <p className="mt-5 leading-8 text-white/80">این مشاوره انجام شده و نتیجهٔ آن در پرونده ثبت است.</p>}
          {phase === "cancelled" && <p className="mt-5 leading-8 text-white/80">این نوبت لغو شده است.</p>}

          {canEnter && (
            <>
              <button type="button" className="btn mt-7 w-full bg-emerald-500 text-white hover:bg-emerald-600" onClick={enter}>
                {video ? <Video size={19} /> : <Phone size={19} />}
                ورود به تماس
              </button>
              <p className="mt-3 text-[0.8125rem] leading-6 text-white/65">مرورگر برای استفاده از {video ? "دوربین و میکروفون" : "میکروفون"} از شما اجازه می‌گیرد.</p>
              {otherIn && <p className="mt-3 text-sm font-medium text-emerald-300">{info.other} در اتاق منتظر شماست.</p>}
            </>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm text-amber-200">
              {error}
            </p>
          )}
          {!canEnter && (
            <Link href={home} className="btn mt-7 bg-white/10 text-white hover:bg-white/20">
              بازگشت به نوبت‌ها
            </Link>
          )}
          <p className="mt-8 flex items-start gap-2 text-start text-[0.8125rem] leading-6 text-white/60">
            <ShieldCheck size={16} className="mt-1 shrink-0" />
            تا {toFa(LATE_WINDOW_MINUTES)} دقیقه پس از زمان نوبت می‌توانید وارد شوید. در نسخهٔ نهایی، تماس ضبط می‌شود و تا ۷ روز برای بیمار و مدیر کلینیک در دسترس است.
          </p>
        </div>
      </Frame>
    );

  const showPreview = video && stream && !cameraOff;
  return (
    <Frame>
      {header}
      <div className="relative mx-4 flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl bg-white/5 pb-40 sm:mx-8 sm:pb-0">
        <span className={`relative grid h-24 w-24 place-items-center rounded-full bg-white/10 text-5xl font-medium transition-shadow duration-200 sm:h-28 sm:w-28 ${otherIn ? "ring-2 ring-emerald-400/70" : ""}`}>
          <span className="relative">{info.other.replace(/^دکتر\s+/, "")[0]}</span>
        </span>
        <p className="mt-5 text-xl font-medium">{info.other}</p>
        <p className={`mt-1 text-sm ${otherIn ? "font-medium text-emerald-300" : "text-white/70"}`} role="status">
          {otherIn ? "در اتاق تماس است" : "هنوز وارد اتاق نشده است"}
        </p>
        <p className="mx-4 mt-4 max-w-md rounded-xl bg-white/10 px-4 py-3 text-center text-[0.8125rem] leading-6 text-white/85 sm:mx-6 sm:mt-6 sm:text-sm sm:leading-7">صدا و تصویر هنوز از این صفحه میان دو طرف منتقل نمی‌شود؛ کلینیک برای برقراری تماس در زمان نوبت با شما هماهنگ می‌کند.</p>

        <div className="absolute bottom-4 end-4 grid h-36 w-28 place-items-center overflow-hidden rounded-xl bg-black/40 text-center text-[0.8125rem] text-white/70 ring-1 ring-white/15 sm:h-44 sm:w-64" aria-label="تصویر شما">
          {showPreview ? <video ref={preview} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" /> : <span className="px-2 leading-6">{mediaError ? `دسترسی به ${video ? "دوربین یا میکروفون" : "میکروفون"} داده نشد` : !stream ? "در حال آماده‌سازی…" : video ? "دوربین خاموش است" : muted ? "میکروفون بسته است" : "میکروفون روشن است"}</span>}
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 px-4 py-6">
        <button type="button" onClick={toggleMic} disabled={!stream} aria-pressed={muted} aria-label={muted ? "باز کردن میکروفون" : "بستن میکروفون"} className={`grid h-14 w-14 place-items-center rounded-full transition-colors disabled:opacity-40 ${muted ? "bg-white text-ink" : "bg-white/10 hover:bg-white/20"}`}>
          {muted ? <MicOff size={22} /> : <Mic size={22} />}
        </button>
        {video && (
          <button type="button" onClick={toggleCamera} disabled={!stream} aria-pressed={cameraOff} aria-label={cameraOff ? "روشن کردن دوربین" : "خاموش کردن دوربین"} className={`grid h-14 w-14 place-items-center rounded-full transition-colors disabled:opacity-40 ${cameraOff ? "bg-white text-ink" : "bg-white/10 hover:bg-white/20"}`}>
            {cameraOff ? <VideoOff size={22} /> : <Video size={22} />}
          </button>
        )}
        <button type="button" onClick={leave} className="flex h-14 items-center gap-2 rounded-full bg-red-600 px-6 font-medium hover:bg-red-700">
          <PhoneOff size={20} />
          پایان تماس
        </button>
      </div>
    </Frame>
  );
}

function Frame({ children }: { children?: React.ReactNode }) {
  return <main className="fade flex min-h-dvh flex-col bg-ink text-white">{children}</main>;
}
