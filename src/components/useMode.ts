"use client";

import { useEffect, useState } from "react";
import { getMode, type Mode } from "@/lib/api";

/**
 * What kind of deployment the page is running in: with the clinic's server behind it or as the
 * browser-only demo, and whether login codes are shown on the screen. Null until that is known.
 */
export function useMode(): Mode | null {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    getMode().then(setMode, () => {});
  }, []);
  return mode;
}
