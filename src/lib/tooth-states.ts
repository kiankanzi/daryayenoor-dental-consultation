import type { Surface } from "./teeth";

// Every condition a tooth can be recorded with, grouped the way the chart legend shows them.

export type StateCategory = "presence" | "disease" | "gum" | "restoration";
/** How a state is drawn: on chosen surfaces, on the whole crown, in the root, on the gum round the tooth, or by replacing the tooth outline. */
export type StateScope = "surface" | "crown" | "root" | "gum" | "tooth";

export interface ToothState {
  id: string;
  label: string;
  category: StateCategory;
  scope: StateScope;
  color: string;
  hint?: string;
}

export const TOOTH_STATES: ToothState[] = [
  // Presence
  { id: "missing", label: "کشیده‌شده", category: "presence", scope: "tooth", color: "#8B7A93", hint: "دندان قبلاً خارج شده است" },
  { id: "congenitally_missing", label: "فقدان مادرزادی", category: "presence", scope: "tooth", color: "#A99CB0", hint: "دندان هیچ‌گاه تشکیل نشده است" },
  { id: "unerupted", label: "رویش‌نیافته", category: "presence", scope: "tooth", color: "#7C8AA8" },
  { id: "partially_erupted", label: "نیمه‌رویش‌یافته", category: "presence", scope: "tooth", color: "#6C8FB5" },
  { id: "impacted", label: "نهفته", category: "presence", scope: "tooth", color: "#56708F" },
  { id: "root_remnant", label: "ریشهٔ باقی‌مانده", category: "presence", scope: "tooth", color: "#8C6A4E" },
  { id: "supernumerary", label: "دندان اضافه", category: "presence", scope: "tooth", color: "#4F8A8B" },
  // Disease and damage
  { id: "complaint", label: "محل مشکل به گفتهٔ بیمار", category: "disease", scope: "tooth", color: "#C98A1B", hint: "دندانی که بیمار از آن شکایت دارد" },
  { id: "caries", label: "پوسیدگی", category: "disease", scope: "surface", color: "#D64545" },
  { id: "fracture", label: "شکستگی یا لب‌پریدگی", category: "disease", scope: "surface", color: "#E07B39" },
  { id: "wear", label: "سایش", category: "disease", scope: "surface", color: "#B58A5A" },
  { id: "discoloration", label: "تغییر رنگ", category: "disease", scope: "crown", color: "#9A8573" },
  { id: "periapical_lesion", label: "ضایعهٔ انتهای ریشه", category: "disease", scope: "root", color: "#B0306A" },
  { id: "mobility", label: "لقی", category: "disease", scope: "tooth", color: "#C2410C", hint: "درجهٔ ۱ تا ۳" },
  { id: "finding", label: "یافتهٔ دیگر", category: "disease", scope: "tooth", color: "#7A5AC2", hint: "آنچه در فهرست نیست؛ در توضیح نوشته می‌شود" },
  // The gum round the tooth
  { id: "gum_bleeding", label: "خونریزی لثه", category: "gum", scope: "gum", color: "#D93848", hint: "با مسواک زدن یا معاینه" },
  { id: "gingivitis", label: "التهاب لثه (ژنژیویت)", category: "gum", scope: "gum", color: "#E5677D" },
  { id: "gum_swelling", label: "تورم یا رشد اضافهٔ لثه", category: "gum", scope: "gum", color: "#D2558A" },
  { id: "gum_abscess", label: "آبسهٔ لثه", category: "gum", scope: "gum", color: "#C2410C" },
  { id: "recession", label: "تحلیل لثه", category: "gum", scope: "gum", color: "#B45F8C", hint: "لثه عقب رفته و ریشه پیداست" },
  { id: "periodontitis", label: "پریودنتیت / پاکت لثه", category: "gum", scope: "gum", color: "#7E3B8F", hint: "از دست رفتن اتصال لثه و استخوان" },
  // Existing or planned dental work
  { id: "filling_amalgam", label: "پرکردگی آمالگام", category: "restoration", scope: "surface", color: "#6B7280" },
  { id: "filling_composite", label: "پرکردگی کامپوزیت", category: "restoration", scope: "surface", color: "#3B82C4" },
  { id: "filling_other", label: "پرکردگی (سایر مواد)", category: "restoration", scope: "surface", color: "#0E9AA7" },
  { id: "sealant", label: "فیشورسیلانت", category: "restoration", scope: "surface", color: "#4CAF7A" },
  { id: "inlay_onlay", label: "اینله / آنله", category: "restoration", scope: "surface", color: "#2F9E8F" },
  { id: "crown", label: "روکش", category: "restoration", scope: "crown", color: "#C9A24D" },
  { id: "veneer", label: "لمینت / ونیر", category: "restoration", scope: "crown", color: "#8E9BEA" },
  { id: "root_canal", label: "درمان ریشه (عصب‌کشی)", category: "restoration", scope: "root", color: "#1F6FB2" },
  { id: "post_core", label: "پست و کور", category: "restoration", scope: "root", color: "#374151" },
  { id: "implant", label: "ایمپلنت", category: "restoration", scope: "tooth", color: "#5B6472" },
  { id: "bridge_abutment", label: "پایهٔ بریج", category: "restoration", scope: "crown", color: "#B8860B" },
  { id: "bridge_pontic", label: "پونتیک بریج", category: "restoration", scope: "tooth", color: "#B8860B" },
  { id: "denture", label: "دندان مصنوعی متحرک", category: "restoration", scope: "tooth", color: "#C77D9B" },
  { id: "orthodontic", label: "دستگاه ارتودنسی", category: "restoration", scope: "tooth", color: "#2E86AB" },
  // only from a treatment plan: cleaning or gum treatment, which clears what it treated once done
  { id: "gum_treatment", label: "جرم‌گیری / درمان لثه", category: "restoration", scope: "gum", color: "#1F9D8B" },
];

/** States a dentist records as a finding; the rest come from other forms. */
export const FINDING_STATES = TOOTH_STATES.filter((s) => s.id !== "complaint" && s.id !== "gum_treatment");

export const STATE_BY_ID: Record<string, ToothState> = Object.fromEntries(TOOTH_STATES.map((s) => [s.id, s]));

export const CATEGORY_LABEL: Record<StateCategory, string> = {
  presence: "وجود و رویش دندان",
  disease: "بیماری و آسیب",
  gum: "لثه",
  restoration: "درمان‌های انجام‌شده یا پیشنهادی",
};

// Each record belongs to one layer, so the chart can tell apart what the patient reported,
// what the doctor found, what is proposed and what has been done.
export type Layer = "reported" | "existing" | "proposed" | "completed";

export const LAYERS: { id: Layer; label: string; hint: string; color: string }[] = [
  { id: "reported", label: "مشکل به گفتهٔ بیمار", hint: "آنچه اکانت منیجر از زبان بیمار ثبت کرده است", color: "#C98A1B" },
  { id: "existing", label: "تشخیص پزشک", hint: "یافته‌هایی که پزشک پس از مشاوره ثبت کرده است", color: "#1E1B2E" },
  { id: "proposed", label: "درمان پیشنهادی", hint: "مواردی که در طرح درمان پیشنهاد شده است", color: "#6B4FBB" },
  { id: "completed", label: "درمان انجام‌شده", hint: "درمان‌های پیشنهادی که انجام شده‌اند", color: "#2E8B57" },
];

export const LAYER_BY_ID = Object.fromEntries(LAYERS.map((l) => [l.id, l])) as Record<Layer, (typeof LAYERS)[number]>;

/**
 * One thing drawn on one tooth. Nobody draws on the chart directly: every mark comes from a form
 * (a problem the account manager recorded, a finding of the doctor, an item of a treatment plan),
 * and marks that came from the same entry share its `source`.
 */
export interface ToothMark {
  id: string;
  /** the problem, finding or plan item this mark was made from */
  source: string;
  fdi: number;
  state: string;
  layer: Layer;
  surfaces?: Surface[];
  /** set when the tooth is marked as part of a named area rather than pointed at */
  area?: string;
  note?: string;
  /** moment the record was made */
  date: string;
  /** moment it stopped applying: a finding taken back, or a proposed treatment that was done */
  until?: string;
  /** who recorded it, as shown to the patient */
  by: string;
  /** the case this record was made for */
  caseId?: string;
}

/** The marks that applied at a moment; without one, those that apply now. */
export function marksAt(marks: ToothMark[], at?: string): ToothMark[] {
  return marks.filter((m) => (at ? m.date <= at && (!m.until || m.until > at) : !m.until));
}

// What a finished treatment does to what was recorded on the tooth before it.
const SURFACE_WORK = new Set(["filling_amalgam", "filling_composite", "filling_other", "sealant", "inlay_onlay"]);
const SURFACE_DAMAGE = new Set(["caries", "fracture", "wear"]);
const COVERING = new Set(["crown", "veneer", "bridge_abutment"]);
// what cleaning or gum treatment clears; a receded gum does not grow back
const GUM_TREATABLE = new Set(["gum_bleeding", "gingivitis", "gum_swelling", "gum_abscess", "periodontitis"]);

/**
 * The mouth as it is, from the records that apply: a treatment that has been done replaces the
 * problem it treated (a filling, the decay on its surfaces; a crown, whatever was on the crown
 * before; an extraction, everything on the tooth) and a newer filling replaces an older one on the
 * same surfaces. Planned treatments are kept, to be drawn as outlines; a problem found after a
 * treatment stays.
 */
export function currentState(marks: ToothMark[]): ToothMark[] {
  const done = marks.filter((m) => m.layer === "completed");
  const out: ToothMark[] = [];
  for (const m of marks) {
    if (m.layer === "proposed") {
      out.push(m);
      continue;
    }
    const later = done.filter((d) => d.fdi === m.fdi && d.id !== m.id && d.date > m.date);
    if (later.length === 0) {
      out.push(m);
      continue;
    }
    // the tooth was taken out afterwards: nothing recorded on it before still applies
    if (m.state !== "missing" && later.some((d) => d.state === "missing")) continue;
    const onCrown = SURFACE_DAMAGE.has(m.state) || SURFACE_WORK.has(m.state) || m.state === "discoloration";
    if (onCrown && later.some((d) => COVERING.has(d.state))) continue;
    if (GUM_TREATABLE.has(m.state) && later.some((d) => d.state === "gum_treatment")) continue;
    if (SURFACE_DAMAGE.has(m.state) || SURFACE_WORK.has(m.state)) {
      const work = later.filter((d) => SURFACE_WORK.has(d.state));
      // done on the whole tooth, or on surfaces the record did not name: the record no longer applies
      if (work.some((d) => !d.surfaces?.length)) continue;
      if (m.surfaces?.length) {
        const left = m.surfaces.filter((s) => !work.some((d) => d.surfaces!.includes(s)));
        if (left.length === 0) continue;
        if (left.length < m.surfaces.length) {
          out.push({ ...m, surfaces: left });
          continue;
        }
      }
    }
    out.push(m);
  }
  return out;
}

/** One entry of the chart's history: everything that came from the same form entry. */
export interface MarkEntry {
  source: string;
  state: string;
  layer: Layer;
  /** teeth that were pointed at */
  teeth: number[];
  /** named areas */
  areas: string[];
  surfaces?: Surface[];
  note?: string;
  date: string;
  until?: string;
  by: string;
}

export function markEntries(marks: ToothMark[]): MarkEntry[] {
  const bySource = new Map<string, MarkEntry>();
  for (const m of marks) {
    const key = `${m.source}|${m.layer}`;
    const e = bySource.get(key) ?? { source: m.source, state: m.state, layer: m.layer, teeth: [], areas: [], surfaces: m.surfaces, note: m.note, date: m.date, until: m.until, by: m.by };
    if (m.area) e.areas.includes(m.area) || e.areas.push(m.area);
    else e.teeth.includes(m.fdi) || e.teeth.push(m.fdi);
    bySource.set(key, e);
  }
  return [...bySource.values()];
}

/** Illustrative records used only by the "sample" preview on the chart. */
export const SAMPLE_MARKS: ToothMark[] = [
  { id: "s1", source: "s1", fdi: 16, state: "filling_amalgam", layer: "existing", surfaces: ["occlusal", "mesial"], date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s2", source: "s2", fdi: 15, state: "caries", layer: "existing", surfaces: ["distal"], date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s3", source: "s3", fdi: 15, state: "filling_composite", layer: "proposed", surfaces: ["distal", "occlusal"], date: "2026-11-05", by: "دکتر نمونه" },
  { id: "s4", source: "s4", fdi: 11, state: "veneer", layer: "proposed", date: "2026-11-05", by: "دکتر نمونه" },
  { id: "s5", source: "s5", fdi: 21, state: "fracture", layer: "reported", surfaces: ["occlusal"], note: "لب‌پریدگی پس از ضربه", date: "2026-10-28", by: "اکانت منیجر" },
  { id: "s6", source: "s6", fdi: 26, state: "root_canal", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s7", source: "s7", fdi: 26, state: "crown", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s8", source: "s8", fdi: 28, state: "impacted", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s9", source: "s9", fdi: 36, state: "missing", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s10", source: "s10", fdi: 36, state: "implant", layer: "proposed", note: "ایمپلنت به‌جای دندان کشیده‌شده", date: "2026-11-05", by: "دکتر نمونه" },
  { id: "s11", source: "s11", fdi: 46, state: "periapical_lesion", layer: "existing", date: "2026-11-06", by: "دکتر نمونه" },
  { id: "s12", source: "s12", fdi: 46, state: "caries", layer: "existing", surfaces: ["occlusal", "buccal"], date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s13", source: "s13", fdi: 47, state: "sealant", layer: "completed", surfaces: ["occlusal"], date: "2026-11-20", by: "دکتر نمونه" },
  { id: "s14", source: "s14", fdi: 48, state: "partially_erupted", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s15", source: "s15", fdi: 31, state: "mobility", layer: "existing", note: "لقی درجهٔ ۱", date: "2026-11-02", by: "دکتر نمونه" },
  ...[42, 41, 31, 32].map((fdi): ToothMark => ({ id: `s16-${fdi}`, source: "s16", fdi, state: "gum_bleeding", layer: "existing", note: "خونریزی لثه هنگام مسواک", date: "2026-11-02", by: "دکتر نمونه" })),
  { id: "s17", source: "s17", fdi: 43, state: "recession", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s18", source: "s18", fdi: 24, state: "gum_abscess", layer: "existing", date: "2026-11-06", by: "دکتر نمونه" },
];
