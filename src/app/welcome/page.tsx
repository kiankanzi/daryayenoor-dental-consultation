"use client";

import Link from "next/link";
import { PhoneCall } from "lucide-react";
import { CONSULTANT_PROMISE_MINUTES } from "@/lib/api";
import { formatMobile, toFa } from "@/lib/format";
import { useSession, useArea } from "@/components/SessionProvider";

export default function WelcomePage() {
  const ready = useArea("patient");
  const { user } = useSession();
  if (!ready || !user) return null;
  return (
    <div className="grid min-h-screen place-items-center px-5 py-10">
      <div className="card page-in w-full max-w-lg p-7 text-center sm:p-10">
        <svg viewBox="0 0 80 80" className="mx-auto h-20 w-20" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx={40} cy={40} r={36} fill="var(--color-brand-50)" />
          <circle cx={40} cy={40} r={36} stroke="var(--color-brand-600)" strokeWidth={3} pathLength={1} className="draw" transform="rotate(-90 40 40)" />
          <path d="M26 41.5 36 51l19-21" stroke="var(--color-brand-600)" strokeWidth={4} pathLength={1} className="draw" style={{ animationDelay: "0.55s", animationDuration: "0.5s" }} />
        </svg>
        <h1 className="mt-6 text-2xl font-extrabold leading-10">{user.firstName} عزیز، ثبت‌نام شما کامل شد</h1>
        <div className="mt-5 flex items-center gap-4 rounded-2xl bg-brand-50 p-5 text-right">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-brand-600 shadow-sm">
            <PhoneCall size={22} />
          </span>
          <p className="font-semibold leading-8">
            مشاور کلینیک حداکثر تا <span className="text-brand-600">{toFa(CONSULTANT_PROMISE_MINUTES)} دقیقهٔ دیگر</span> با شما تماس می‌گیرد.
          </p>
        </div>
        <p className="mt-5 leading-8 text-muted">
          تماس با شمارهٔ{" "}
          <span dir="ltr" className="font-semibold text-ink">
            {formatMobile(user.mobile)}
          </span>{" "}
          گرفته می‌شود. مشاور مشکل شما را می‌پرسد، پرونده را تشکیل می‌دهد و نوبت مشاوره با دندانپزشک را هماهنگ می‌کند.
        </p>
        <Link href="/home" className="btn btn-primary mt-7 w-full">
          رفتن به صفحهٔ من
        </Link>
      </div>
    </div>
  );
}
