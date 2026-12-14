// Tooth catalogue using FDI (ISO 3950) two-digit notation.
// Permanent teeth: quadrants 1-4, positions 1-8. Primary teeth: quadrants 5-8, positions 1-5.
// Dimensions are average anatomical values in millimetres and only drive the drawing.

export type Dentition = "permanent" | "primary";
export type Arch = "upper" | "lower";
export type Side = "right" | "left"; // the patient's right / left
export type ToothGroup = "incisor" | "canine" | "premolar" | "molar";
export type Surface = "mesial" | "distal" | "buccal" | "lingual" | "occlusal";

export interface Tooth {
  fdi: number;
  dentition: Dentition;
  arch: Arch;
  side: Side;
  /** 1 = next to the midline, counting backwards */
  pos: number;
  group: ToothGroup;
  /** short Persian name without arch/side */
  name: string;
  /** mesiodistal crown width */
  width: number;
  /** buccolingual crown depth */
  depth: number;
  crown: number;
  root: number;
  roots: 1 | 2 | 3;
  /** roots usually fused (third molars) */
  fused?: boolean;
}

type Row = [name: string, group: ToothGroup, width: number, depth: number, crown: number, root: number, roots: 1 | 2 | 3, fused?: boolean];

const PERMANENT: Record<Arch, Row[]> = {
  upper: [
    ["پیشین میانی", "incisor", 8.5, 7, 10.5, 13, 1],
    ["پیشین کناری", "incisor", 6.5, 6, 9, 13, 1],
    ["نیش", "canine", 7.5, 8, 10, 17, 1],
    ["آسیای کوچک اول", "premolar", 7, 9, 8.5, 14, 2],
    ["آسیای کوچک دوم", "premolar", 7, 9, 8.5, 14, 1],
    ["آسیای بزرگ اول", "molar", 10, 11, 7.5, 12.5, 3],
    ["آسیای بزرگ دوم", "molar", 9, 11, 7, 11.5, 3],
    ["آسیای بزرگ سوم (عقل)", "molar", 8.5, 10, 6.5, 11, 3, true],
  ],
  lower: [
    ["پیشین میانی", "incisor", 5, 6, 9, 12.5, 1],
    ["پیشین کناری", "incisor", 5.5, 6.5, 9.5, 14, 1],
    ["نیش", "canine", 7, 7.5, 11, 16, 1],
    ["آسیای کوچک اول", "premolar", 7, 7.5, 8.5, 14, 1],
    ["آسیای کوچک دوم", "premolar", 7, 8, 8, 14.5, 1],
    ["آسیای بزرگ اول", "molar", 11, 10.5, 7.5, 14, 2],
    ["آسیای بزرگ دوم", "molar", 10.5, 10, 7, 13, 2],
    ["آسیای بزرگ سوم (عقل)", "molar", 10, 9.5, 7, 11, 2, true],
  ],
};

const PRIMARY: Record<Arch, Row[]> = {
  upper: [
    ["پیشین میانی شیری", "incisor", 6.5, 5, 6, 10, 1],
    ["پیشین کناری شیری", "incisor", 5.1, 4.8, 5.6, 11.4, 1],
    ["نیش شیری", "canine", 7, 7, 6.5, 13.5, 1],
    ["آسیای اول شیری", "molar", 7.3, 8.5, 5.1, 10, 3],
    ["آسیای دوم شیری", "molar", 8.2, 10, 5.7, 11.7, 3],
  ],
  lower: [
    ["پیشین میانی شیری", "incisor", 4.2, 4, 5, 9, 1],
    ["پیشین کناری شیری", "incisor", 4.1, 4, 5.2, 10, 1],
    ["نیش شیری", "canine", 5, 4.8, 6, 11.5, 1],
    ["آسیای اول شیری", "molar", 7.7, 7, 6, 9.8, 2],
    ["آسیای دوم شیری", "molar", 9.9, 8.7, 5.5, 11.3, 2],
  ],
};

function build(dentition: Dentition): Tooth[] {
  const table = dentition === "permanent" ? PERMANENT : PRIMARY;
  const base = dentition === "permanent" ? 0 : 4;
  const quadrants: [number, Arch, Side][] = [
    [1, "upper", "right"],
    [2, "upper", "left"],
    [3, "lower", "left"],
    [4, "lower", "right"],
  ];
  const out: Tooth[] = [];
  for (const [q, arch, side] of quadrants) {
    table[arch].forEach(([name, group, width, depth, crown, root, roots, fused], i) => {
      out.push({ fdi: (q + base) * 10 + i + 1, dentition, arch, side, pos: i + 1, group, name, width, depth, crown, root, roots, fused });
    });
  }
  return out;
}

export const PERMANENT_TEETH = build("permanent");
export const PRIMARY_TEETH = build("primary");
export const ALL_TEETH = [...PERMANENT_TEETH, ...PRIMARY_TEETH];

/** What a chart shows: one of the two sets, or a child's mouth between them. */
export type ChartDentition = Dentition | "mixed";

/** Usual age, in years, at which each permanent tooth comes in (positions 1 to 8). */
const ERUPTION_AGE: Record<Arch, number[]> = {
  upper: [7, 8, 11, 10, 11, 6, 12, 18],
  lower: [6, 7, 10, 10, 11, 6, 12, 18],
};

/**
 * The teeth of a child who is between the two sets. Each of the first five places of a quadrant
 * holds either the primary tooth or the permanent one that replaces it: the one that has records,
 * and with no records the one usual at the child's age. The permanent molars behind them replace
 * nothing, so each is drawn once it has usually come in (the first at about 6, the second at about
 * 12) or as soon as something is recorded on it; wisdom teeth only when recorded.
 */
export function mixedTeeth(age: number, recorded: ReadonlySet<number> = new Set()): Tooth[] {
  return PERMANENT_TEETH.flatMap((permanent) => {
    if (permanent.pos > 5) {
      const erupted = permanent.pos < 8 && age >= ERUPTION_AGE[permanent.arch][permanent.pos - 1];
      return erupted || recorded.has(permanent.fdi) ? [permanent] : [];
    }
    const primary = PRIMARY_TEETH.find((t) => t.arch === permanent.arch && t.side === permanent.side && t.pos === permanent.pos)!;
    if (recorded.has(permanent.fdi)) return [permanent];
    if (recorded.has(primary.fdi)) return [primary];
    return [age >= ERUPTION_AGE[permanent.arch][permanent.pos - 1] ? permanent : primary];
  });
}

/**
 * Parts of the mouth that can be named as a whole when a problem or a finding is not about single
 * teeth: the mouth, a jaw, a quadrant, or one of the six segments (front teeth, and the back teeth
 * of each side). Sides are the patient's own.
 */
export const AREAS = [
  { id: "all", label: "کل دهان", group: "mouth" },
  { id: "upper", label: "فک بالا", group: "jaw" },
  { id: "lower", label: "فک پایین", group: "jaw" },
  { id: "q1", label: "بالا راست", group: "quadrant" },
  { id: "q2", label: "بالا چپ", group: "quadrant" },
  { id: "q4", label: "پایین راست", group: "quadrant" },
  { id: "q3", label: "پایین چپ", group: "quadrant" },
  { id: "s1", label: "دندان‌های عقب بالا راست", group: "segment" },
  { id: "s2", label: "دندان‌های جلو بالا", group: "segment" },
  { id: "s3", label: "دندان‌های عقب بالا چپ", group: "segment" },
  { id: "s6", label: "دندان‌های عقب پایین راست", group: "segment" },
  { id: "s5", label: "دندان‌های جلو پایین", group: "segment" },
  { id: "s4", label: "دندان‌های عقب پایین چپ", group: "segment" },
] as const;
export type AreaId = (typeof AREAS)[number]["id"];
export const AREA_LABEL = Object.fromEntries(AREAS.map((a) => [a.id, a.label])) as Record<AreaId, string>;
// (own names only: "constructor" and the like are not areas)
export const isArea = (id: unknown): id is AreaId => typeof id === "string" && Object.hasOwn(AREA_LABEL, id);

const IN_AREA: Record<AreaId, (t: Tooth) => boolean> = {
  all: () => true,
  upper: (t) => t.arch === "upper",
  lower: (t) => t.arch === "lower",
  q1: (t) => t.arch === "upper" && t.side === "right",
  q2: (t) => t.arch === "upper" && t.side === "left",
  q3: (t) => t.arch === "lower" && t.side === "left",
  q4: (t) => t.arch === "lower" && t.side === "right",
  // front teeth are the incisors and canines; everything behind them is a back tooth
  s1: (t) => t.arch === "upper" && t.side === "right" && t.pos > 3,
  s2: (t) => t.arch === "upper" && t.pos <= 3,
  s3: (t) => t.arch === "upper" && t.side === "left" && t.pos > 3,
  s4: (t) => t.arch === "lower" && t.side === "left" && t.pos > 3,
  s5: (t) => t.arch === "lower" && t.pos <= 3,
  s6: (t) => t.arch === "lower" && t.side === "right" && t.pos > 3,
};

/** The teeth of an area, of both sets: a chart shows whichever of them it is drawing. */
export function areaTeeth(area: AreaId): Tooth[] {
  return ALL_TEETH.filter(IN_AREA[area]);
}

/** "دندان ۱۶، ۱۷ | فک پایین": where something is, in words. */
export function whereText(teeth: number[], areas: string[], fa: (n: number) => string): string {
  const named = areas.filter(isArea).map((a) => AREA_LABEL[a]);
  const pointed = teeth.length ? `دندان ${[...teeth].sort((a, b) => a - b).map(fa).join("، ")}` : "";
  return [pointed, ...named].filter(Boolean).join(" | ");
}

export function teethOf(dentition: Dentition): Tooth[] {
  return dentition === "permanent" ? PERMANENT_TEETH : PRIMARY_TEETH;
}

/** The view a chart opens on for a person of this age: children up to five have primary teeth only, up to twelve a mix. */
export function dentitionAt(age: number | null): ChartDentition {
  return age === null || age > 12 ? "permanent" : age < 6 ? "primary" : "mixed";
}

export function toothByFdi(fdi: number): Tooth | undefined {
  return ALL_TEETH.find((t) => t.fdi === fdi);
}

export function isAnterior(t: Tooth): boolean {
  return t.group === "incisor" || t.group === "canine";
}

export function fullName(t: Tooth): string {
  return `${t.name} ${t.arch === "upper" ? "بالا" : "پایین"}، سمت ${t.side === "right" ? "راست" : "چپ"}`;
}

export const GROUP_LABEL: Record<ToothGroup, string> = {
  incisor: "دندان پیشین (برنده)",
  canine: "دندان نیش",
  premolar: "آسیای کوچک (پرمولر)",
  molar: "آسیای بزرگ (مولر)",
};

/** Surface names depend on where the tooth sits in the mouth. */
export function surfaceLabel(t: Tooth, s: Surface): { name: string; hint: string } {
  switch (s) {
    case "mesial":
      return { name: "مزیال", hint: "سطح رو به خط میانی صورت" };
    case "distal":
      return { name: "دیستال", hint: "سطح رو به انتهای فک" };
    case "buccal":
      return isAnterior(t) ? { name: "لبیال", hint: "سطح رو به لب" } : { name: "باکال", hint: "سطح رو به گونه" };
    case "lingual":
      return t.arch === "upper" ? { name: "پالاتال", hint: "سطح رو به کام" } : { name: "لینگوال", hint: "سطح رو به زبان" };
    case "occlusal":
      return isAnterior(t) ? { name: "اینسایزال", hint: "لبهٔ برنده" } : { name: "اکلوزال", hint: "سطح جونده" };
  }
}

export const SURFACES: Surface[] = ["mesial", "distal", "buccal", "lingual", "occlusal"];
