"use client";

import { useEffect, useState } from "react";
import { CONSULTANT_PROMISE_MINUTES } from "@/lib/api";
import { toFa } from "@/lib/format";

/** Seconds left of the promised time, counted from the moment the patient entered the queue; null before the first tick. */
export function useCountdown(queuedAt: string | undefined): number | null {
  const total = CONSULTANT_PROMISE_MINUTES * 60;
  const deadline = queuedAt ? new Date(queuedAt).getTime() + total * 1000 : 0;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [deadline]);
  return left;
}

/** The ring that empties while the patient waits for the account manager's call. */
export default function CountdownRing({ left, size = "h-32 w-32" }: { left: number | null; size?: string }) {
  const total = CONSULTANT_PROMISE_MINUTES * 60;
  const mm = left === null ? "--" : String(Math.floor(left / 60)).padStart(2, "0");
  const ss = left === null ? "--" : String(left % 60).padStart(2, "0");
  const R = 52;
  const C = 2 * Math.PI * R;
  const fraction = left === null ? 1 : left / total;
  return (
    <div className={`relative shrink-0 ${size}`} role="timer" aria-label={`زمان باقی‌مانده تا تماس اکانت منیجر: ${toFa(mm)} دقیقه و ${toFa(ss)} ثانیه`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx={60} cy={60} r={R} fill="none" stroke="var(--color-brand-100)" strokeWidth={7} />
        <circle cx={60} cy={60} r={R} fill="none" stroke="var(--color-brand-600)" strokeWidth={7} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - fraction)} style={{ transition: "stroke-dashoffset 1s linear" }} />
      </svg>
      <p dir="ltr" className="absolute inset-0 grid place-items-center text-2xl font-extrabold tabular-nums text-brand-700">
        {toFa(mm)}:{toFa(ss)}
      </p>
    </div>
  );
}
