"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PhoneCall } from "lucide-react";
import { CONSULTANT_PROMISE_MINUTES, displayName, getPerson, type User } from "@/lib/api";
import { LOCKED_NOTICE } from "@/lib/case-meta";
import { formatMobile, toFa } from "@/lib/format";
import CountdownRing, { useCountdown } from "@/components/Countdown";
import { useSession, useArea } from "@/components/SessionProvider";
import { Loading } from "@/components/Loading";

export default function WelcomePage() {
  const ready = useArea("patient");
  const { user } = useSession();
  const left = useCountdown(user?.queuedAt);
  const [preferred, setPreferred] = useState<User | null>(null);
  useEffect(() => {
    if (user?.preferredDoctorId) getPerson(user.preferredDoctorId).then(setPreferred, () => {});
  }, [user?.preferredDoctorId]);
  if (!ready || !user) return <Loading full />;
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <div className="card page-in w-full max-w-lg p-7 text-center sm:p-10">
        <h1 className="text-2xl font-extrabold leading-10">{user.firstName} عزیز، ثبت‌نام شما کامل شد</h1>
        <div className="mt-6 flex justify-center">
          <CountdownRing left={left} size="h-36 w-36" />
        </div>
        <p className="mt-2 text-sm text-muted">{left === 0 ? "اکانت منیجر به‌زودی تماس می‌گیرد" : "زمان باقی‌مانده تا تماس اکانت منیجر"}</p>
        <div className="mt-5 flex items-center gap-4 rounded-2xl bg-brand-50 p-5 text-right">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-brand-600 shadow-sm">
            <PhoneCall size={22} />
          </span>
          <p className="font-semibold leading-8">
            اکانت منیجر کلینیک حداکثر تا <span className="text-brand-600">{toFa(CONSULTANT_PROMISE_MINUTES)} دقیقه</span> پس از ثبت‌نام با شما تماس می‌گیرد.
          </p>
        </div>
        <p className="mt-5 leading-8 text-muted">
          تماس با شمارهٔ{" "}
          <span dir="ltr" className="font-semibold text-ink">
            {formatMobile(user.mobile)}
          </span>{" "}
          گرفته می‌شود. اکانت منیجر مشکل شما را می‌پرسد، مشاوره را ثبت می‌کند و نوبت مشاوره با {preferred ? displayName(preferred) : "دندانپزشک"} را هماهنگ می‌کند.
        </p>
        <p className="mt-3 text-sm leading-7 text-muted">تا آن زمان می‌توانید برای اکانت منیجر پیام بگذارید. {LOCKED_NOTICE}</p>
        <Link href="/home" className="btn btn-primary mt-7 w-full">
          رفتن به صفحهٔ من
        </Link>
      </div>
    </main>
  );
}
