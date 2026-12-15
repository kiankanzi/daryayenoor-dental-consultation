import { useCallback, useEffect, useState } from "react";
import type { ChartView } from "@/components/ToothChart";
import { ageFromBirthYear } from "@/lib/format";
import { dentitionAt, type ChartDentition } from "@/lib/teeth";

// The switches above a tooth chart, shared by every page that shows one.

export const VIEWS = [
  ["occlusal", "نمای بالا"],
  ["frontal", "نمای روبه‌رو"],
] as const;

const SETS = [
  ["permanent", "دائمی"],
  ["primary", "شیری"],
] as const;
const WITH_MIXED = [["mixed", "مخلوط"], ...SETS] as const;

type Born = { birthYear?: number } | null | undefined;

export const ageOf = (person: Born): number | null => (person?.birthYear ? ageFromBirthYear(person.birthYear) : null);

/** The mixed view is offered for the ages at which a child can have both sets, and when the age is not known. */
export function dentitionOptions(age: number | null): readonly (readonly [ChartDentition, string])[] {
  return age === null || (age >= 5 && age <= 14) ? WITH_MIXED : SETS;
}

export const defaultDentition = (person: Born): ChartDentition => dentitionAt(ageOf(person));

const VIEW_KEY = "daryayenoor-chart-view";
const VIEW_CHANGED = "chart-view-changed";

/**
 * The view every chart shows, top or front. Choosing it on one chart switches all of them, and the
 * choice is remembered on this device.
 */
export function useChartView(): [ChartView, (view: ChartView) => void] {
  const [view, setView] = useState<ChartView>("occlusal");
  useEffect(() => {
    const read = () => {
      try {
        const saved = localStorage.getItem(VIEW_KEY);
        if (saved === "occlusal" || saved === "frontal") setView(saved);
      } catch {
        // storage refused: every chart starts from the top view
      }
    };
    read();
    window.addEventListener(VIEW_CHANGED, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(VIEW_CHANGED, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  const choose = useCallback((next: ChartView) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // only this chart changes
    }
    window.dispatchEvent(new Event(VIEW_CHANGED));
  }, []);
  return [view, choose];
}
