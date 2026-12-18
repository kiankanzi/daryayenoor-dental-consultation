"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PhoneCall } from "lucide-react";
import { CONSULTANT_PROMISE_MINUTES, getPerson } from "@/lib/api";
import { LOCKED_NOTICE } from "@/lib/case-meta";
import { formatMobile, toFa } from "@/lib/format";
import CountdownRing, { useCountdown } from "@/components/Countdown";
import { useSession, useArea } from "@/components/SessionProvider";
import { Loading } from "@/components/Loading";

export default function WelcomePage() {
  const ready = useArea("patient");
  const { user } = useSession();
  const left = useCountdown(user?.queuedAt);
  // older accounts chose a doctor; for them the doctor's specialty is what is shown
  const [legacy, setLegacy] = useState<string>();
  useEffect(() => {
    if (!user?.preferredSpecialty && user?.preferredDoctorId) getPerson(user.preferredDoctorId).then((d) => setLegacy(d?.specialty), () => {});
  }, [user?.preferredSpecialty, user?.preferredDoctorId]);
  const specialty = user?.preferredSpecialty ?? legacy;
  if (!ready || !user) return <Loading full />;
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <div className="card page-in w-full max-w-lg p-7 text-center sm:p-10">
        <h1 className="text-2xl font-semibold leading-10">ثبت‌نام شما کامل شد</h1>
        <div className="mt-6 flex justify-center">
          <CountdownRing left={left} size="h-36 w-36" />
        </div>
        <p className="mt-2 text-sm text-faint">{left === 0 ? "اکانت منیجر به‌زودی تماس می‌گیرد" : "زمان باقی‌مانده تا تماس اکانت منیجر"}</p>
        <div className="mt-6 flex items-start gap-3 border-t border-line pt-6 text-start">
          <PhoneCall size={20} className="mt-1.5 shrink-0 text-faint" />
          <p className="font-medium leading-8">اکانت منیجر کلینیک حداکثر تا {toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه پس از ثبت‌نام با شما تماس می‌گیرد.</p>
        </div>
        <p className="mt-3 text-start leading-8 text-muted">
          تماس با شمارهٔ{" "}
          <span dir="ltr" className="font-medium text-ink">
            {formatMobile(user.mobile)}
          </span>{" "}
          گرفته می‌شود. اکانت منیجر مشکل شما را می‌پرسد، مشاوره را ثبت می‌کند و نوبت مشاوره با {specialty ?? "دندانپزشک"} را هماهنگ می‌کند.
        </p>
        <p className="mt-3 text-start text-sm leading-7 text-faint">تا آن زمان می‌توانید برای اکانت منیجر پیام بگذارید. {LOCKED_NOTICE}</p>
        <Link href="/home" className="btn btn-primary mt-7 w-full">
          رفتن به صفحهٔ من
        </Link>
      </div>
    </main>
  );
}
