"use client";

import { useEffect, useState } from "react";
import Spinner from "@/components/Spinner";
import { BUSY_CHANGED, busyCount } from "@/lib/activity";

/** Shown in place of something that is still loading. `full` fills the screen, for a whole page. */
export function Loading({ full, label = "در حال بارگذاری…" }: { full?: boolean; label?: string }) {
  return (
    <div className={`loading-in flex items-center justify-center gap-3 text-sm text-muted ${full ? "min-h-[70vh]" : "py-14"}`} role="status" aria-live="polite" data-loading>
      <Spinner className="text-brand-600" />
      {label}
    </div>
  );
}

/** Placeholder rows the shape of a list that is loading. */
export function LoadingList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="loading-in space-y-3 py-2" role="status" aria-label="در حال بارگذاری" data-loading>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-16" style={{ opacity: 1 - i * 0.22 }} />
      ))}
    </div>
  );
}

/**
 * A thin moving bar along the top of the screen while the app waits for the server: loading a page,
 * saving, uploading. It appears only if the wait lasts long enough to notice.
 */
export function LoadingBar() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const update = () => {
      window.clearTimeout(timer);
      if (busyCount() > 0) timer = window.setTimeout(() => setOn(true), 150);
      else setOn(false);
    };
    window.addEventListener(BUSY_CHANGED, update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(BUSY_CHANGED, update);
    };
  }, []);
  return <div className="loading-bar" data-on={on || undefined} aria-hidden="true" />;
}
