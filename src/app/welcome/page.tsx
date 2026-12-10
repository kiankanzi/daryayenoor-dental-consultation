"use client";

import Link from "next/link";
import { CONSULTANT_PROMISE_MINUTES } from "@/lib/api";
import { formatMobile, toFa } from "@/lib/format";
import { useSession, useStage } from "@/components/SessionProvider";
import { CLINIC_NAME, Logo } from "@/components/Brand";

export default function WelcomePage() {
  const ready = useStage("ready");
  const { user } = useSession();
  if (!ready || !user) return null;
  return (
    <div className="grid min-h-screen place-items-center bg-plum-50 px-5 py-10">
      <div className="w-full max-w-lg rounded-3xl bg-white p-7 text-center sm:p-10">
        <Logo size={56} className="mx-auto" />
        <p className="mt-2 text-sm font-semibold text-muted">{CLINIC_NAME}</p>
        <h1 className="mt-6 text-2xl font-extrabold leading-10">{user.firstName} عزیز، ثبت‌نام شما کامل شد</h1>
        <p className="mt-5 rounded-2xl bg-plum-600 px-5 py-5 text-lg font-semibold leading-9 text-white">
          مشاور کلینیک حداکثر تا {toFa(CONSULTANT_PROMISE_MINUTES)} دقیقهٔ دیگر با شما تماس می‌گیرد.
        </p>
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
