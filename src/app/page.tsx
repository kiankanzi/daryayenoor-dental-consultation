"use client";

import { useStage } from "@/components/SessionProvider";

// The root address only forwards people to the right step.
export default function Index() {
  useStage();
  return <div className="grid min-h-screen place-items-center text-muted">در حال بارگذاری…</div>;
}
