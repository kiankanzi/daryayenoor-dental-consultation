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
