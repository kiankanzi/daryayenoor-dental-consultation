// Treatments a dentist can put in a treatment plan, and what each one asks for.
// `state` is how the treatment is drawn on the tooth chart; `tooth` says whether a tooth must be named.

/**
 * Where a treatment is done:
 *   tooth  one tooth (a filling, a root canal)
 *   teeth  one tooth or several, each a unit (crowns, extractions, implants)
 *   span   neighbouring teeth joined into one piece, each a supporting tooth or a replaced one (a bridge)
 *   arch   the upper jaw, the lower jaw or both (a denture, a brace, whitening)
 *   areas  optionally parts of the mouth (cleaning, gum treatment)
 */
export type Where = "tooth" | "teeth" | "span" | "arch" | "areas";

/** A choice the dentist makes for this treatment, such as the material. The first choice is the usual one. */
export interface TreatmentOption {
  id: string;
  label: string;
  choices: [id: string, label: string][];
}

export interface Treatment {
  id: string;
  label: string;
  state?: string;
  tooth: boolean;
  where: Where;
  /** the treated surfaces of the tooth are named */
  surfaces?: boolean;
  options?: TreatmentOption[];
  /** the usual price is for one tooth or one unit; the plan's price multiplies it */
  perUnit?: boolean;
}

const CROWN_MATERIAL: TreatmentOption = {
  id: "material",
  label: "جنس",
  choices: [
    ["zirconia", "زیرکونیا"],
    ["pfm", "متال‌سرامیک (PFM)"],
    ["emax", "تمام‌سرامیک (ای‌مکس)"],
    ["metal", "تمام‌فلز"],
    ["temporary", "موقت"],
  ],
};

export const TREATMENTS: Treatment[] = [
  { id: "filling_composite", label: "ترمیم کامپوزیت", state: "filling_composite", tooth: true, where: "tooth", surfaces: true },
  { id: "filling_amalgam", label: "ترمیم آمالگام", state: "filling_amalgam", tooth: true, where: "tooth", surfaces: true },
  {
    id: "root_canal",
    label: "درمان ریشه (عصب‌کشی)",
    state: "root_canal",
    tooth: true,
    where: "tooth",
    options: [
      { id: "kind", label: "نوع درمان", choices: [["first", "درمان اولیه"], ["retreatment", "درمان مجدد ریشه"]] },
      { id: "canals", label: "تعداد کانال", choices: [["1", "۱"], ["2", "۲"], ["3", "۳"], ["4", "۴"]] },
    ],
  },
  { id: "post_core", label: "پست و کور", state: "post_core", tooth: true, where: "tooth", options: [{ id: "post", label: "نوع پست", choices: [["fiber", "فایبر"], ["cast", "ریختگی فلزی"], ["prefab", "پیش‌ساختهٔ فلزی"]] }] },
  { id: "crown", label: "روکش", state: "crown", tooth: true, where: "teeth", perUnit: true, options: [CROWN_MATERIAL] },
  { id: "veneer", label: "لمینت / ونیر", state: "veneer", tooth: true, where: "teeth", perUnit: true, options: [{ id: "material", label: "جنس", choices: [["porcelain", "لمینت سرامیکی"], ["composite", "ونیر کامپوزیت"]] }] },
  {
    id: "inlay_onlay",
    label: "اینله / آنله",
    state: "inlay_onlay",
    tooth: true,
    where: "tooth",
    surfaces: true,
    options: [
      { id: "type", label: "نوع", choices: [["inlay", "اینله"], ["onlay", "آنله"]] },
      { id: "material", label: "جنس", choices: [["ceramic", "سرامیک"], ["composite", "کامپوزیت"], ["gold", "طلا"]] },
    ],
  },
  { id: "extraction", label: "کشیدن دندان", state: "missing", tooth: true, where: "teeth", perUnit: true },
  {
    id: "surgical_extraction",
    label: "جراحی دندان نهفته",
    state: "missing",
    tooth: true,
    where: "teeth",
    perUnit: true,
    options: [{ id: "depth", label: "نهفتگی", choices: [["soft", "در بافت نرم"], ["partial", "نسبی در استخوان"], ["bony", "کامل در استخوان"]] }],
  },
  {
    id: "implant",
    label: "ایمپلنت",
    state: "implant",
    tooth: true,
    where: "teeth",
    perUnit: true,
    options: [
      { id: "stage", label: "شامل", choices: [["with_crown", "پایه و روکش"], ["fixture", "فقط پایه (فیکسچر)"]] },
      { id: "graft", label: "پیوند استخوان", choices: [["no", "لازم نیست"], ["yes", "همراه با پیوند استخوان"], ["sinus", "همراه با سینوس‌لیفت"]] },
    ],
  },
  { id: "bridge", label: "بریج", state: "bridge_abutment", tooth: true, where: "span", perUnit: true, options: [CROWN_MATERIAL] },
  { id: "sealant", label: "فیشورسیلانت", state: "sealant", tooth: true, where: "teeth", perUnit: true },
  {
    id: "denture",
    label: "دندان مصنوعی متحرک",
    state: "denture",
    tooth: false,
    where: "arch",
    perUnit: true,
    options: [
      { id: "type", label: "نوع", choices: [["complete", "کامل"], ["partial", "پارسیل"], ["immediate", "فوری (پس از کشیدن)"]] },
      { id: "material", label: "جنس", choices: [["acrylic", "آکریلی"], ["flexible", "فلکسیبل"], ["cast", "اسکلت فلزی (کست)"]] },
    ],
  },
  {
    id: "orthodontic",
    label: "ارتودنسی",
    state: "orthodontic",
    tooth: false,
    where: "arch",
    options: [{ id: "appliance", label: "دستگاه", choices: [["fixed", "ثابت (براکت)"], ["clear", "الاینر شفاف"], ["removable", "پلاک متحرک"]] }],
  },
  { id: "scaling", label: "جرم‌گیری و بروساژ", state: "gum_treatment", tooth: false, where: "areas", options: [{ id: "depth", label: "نوع", choices: [["routine", "جرم‌گیری معمول"], ["deep", "جرم‌گیری عمقی"]] }] },
  {
    id: "gum",
    label: "درمان لثه",
    state: "gum_treatment",
    tooth: false,
    where: "areas",
    options: [{ id: "procedure", label: "روش", choices: [["curettage", "کورتاژ"], ["flap", "جراحی فلپ"], ["graft", "پیوند لثه"], ["lengthening", "افزایش طول تاج"]] }],
  },
  { id: "bleaching", label: "سفید کردن دندان", tooth: false, where: "arch", options: [{ id: "method", label: "روش", choices: [["office", "در مطب"], ["home", "در منزل با ناودان"]] }] },
  { id: "other", label: "سایر", tooth: false, where: "teeth" },
];

export const TREATMENT_BY_ID: Record<string, Treatment> = Object.fromEntries(TREATMENTS.map((t) => [t.id, t]));

/** Treatments the clinic adds itself ask for teeth if any, and nothing else. */
export const CUSTOM_TREATMENT = { where: "teeth" as Where, tooth: false };

export const ARCHES = [
  ["upper", "فک بالا"],
  ["lower", "فک پایین"],
] as const;
export type ArchId = (typeof ARCHES)[number][0];

/** The label of a chosen option, for showing an item: "جنس: زیرکونیا". */
export function optionText(t: Pick<Treatment, "options"> | undefined, chosen: Record<string, string> | undefined): string[] {
  if (!t?.options || !chosen) return [];
  return t.options.flatMap((o) => {
    const c = o.choices.find(([id]) => id === chosen[o.id]);
    return c ? [`${o.label}: ${c[1]}`] : [];
  });
}

/**
 * The teeth of each arch in order from one end to the other, for spans such as a bridge: the
 * patient's right back tooth first, round the front, to the left back tooth.
 */
export function archOrder(fdis: readonly number[]): number[] {
  const quadrant = (f: number) => Math.floor(f / 10) % 4 || 4;
  const pos = (f: number) => f % 10;
  // right side counts down to the midline, left side up from it
  const key = (f: number) => {
    const q = quadrant(f);
    const upper = q === 1 || q === 2;
    const right = q === 1 || q === 4;
    return (upper ? 0 : 100) + (right ? 50 - pos(f) : 50 + pos(f));
  };
  return [...fdis].sort((a, b) => key(a) - key(b));
}
