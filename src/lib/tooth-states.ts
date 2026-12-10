import type { Surface } from "./teeth";

// Every condition a tooth can be recorded with, grouped the way the chart legend shows them.

export type StateCategory = "presence" | "disease" | "restoration";
/** How a state is drawn: on chosen surfaces, on the whole crown, in the root, or by replacing the tooth outline. */
export type StateScope = "surface" | "crown" | "root" | "tooth";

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
  { id: "review", label: "نیاز به نظر همکار", category: "disease", scope: "tooth", color: "#D9488B", hint: "دندانی که پزشک برای بررسی همکار مشخص کرده است" },
  { id: "caries", label: "پوسیدگی", category: "disease", scope: "surface", color: "#D64545" },
  { id: "fracture", label: "شکستگی یا لب‌پریدگی", category: "disease", scope: "surface", color: "#E07B39" },
  { id: "wear", label: "سایش", category: "disease", scope: "surface", color: "#B58A5A" },
  { id: "discoloration", label: "تغییر رنگ", category: "disease", scope: "crown", color: "#9A8573" },
  { id: "periapical_lesion", label: "ضایعهٔ انتهای ریشه", category: "disease", scope: "root", color: "#B0306A" },
  { id: "mobility", label: "لقی", category: "disease", scope: "tooth", color: "#C2410C", hint: "درجهٔ ۱ تا ۳" },
  { id: "recession", label: "تحلیل لثه / درگیری پریودنتال", category: "disease", scope: "tooth", color: "#DB5A8A" },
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
];

export const STATE_BY_ID: Record<string, ToothState> = Object.fromEntries(TOOTH_STATES.map((s) => [s.id, s]));

export const CATEGORY_LABEL: Record<StateCategory, string> = {
  presence: "وجود و رویش دندان",
  disease: "بیماری و آسیب",
  restoration: "درمان‌های انجام‌شده یا پیشنهادی",
};

// Each record belongs to one layer, so the chart can tell apart what the patient reported,
// what a doctor confirmed, what is proposed and what has been done.
export type Layer = "reported" | "existing" | "proposed" | "completed" | "referral";

export const LAYERS: { id: Layer; label: string; hint: string; color: string }[] = [
  { id: "reported", label: "گزارش بیمار", hint: "آنچه بیمار یا مشاور به‌عنوان مشکل ثبت کرده است", color: "#C98A1B" },
  { id: "existing", label: "وضعیت موجود", hint: "یافته‌های تأییدشده توسط دندانپزشک", color: "#1E1B2E" },
  { id: "proposed", label: "درمان پیشنهادی", hint: "مواردی که در طرح درمان پیشنهاد شده است", color: "#6B4FBB" },
  { id: "completed", label: "درمان انجام‌شده", hint: "درمان‌های پیشنهادی که انجام شده‌اند", color: "#2E8B57" },
  { id: "referral", label: "ارجاع برای بررسی", hint: "دندان‌هایی که پزشک برای نظر همکار مشخص کرده است", color: "#D9488B" },
];

export const LAYER_BY_ID = Object.fromEntries(LAYERS.map((l) => [l.id, l])) as Record<Layer, (typeof LAYERS)[number]>;

export interface ToothMark {
  id: string;
  fdi: number;
  state: string;
  layer: Layer;
  surfaces?: Surface[];
  note?: string;
  /** ISO date the record was made */
  date: string;
  /** who recorded it, as shown to the patient */
  by: string;
  /** the case this record was made for, when there is one */
  caseId?: string;
  /** comes from a referral or a treatment plan, so it cannot be removed on the chart */
  locked?: boolean;
}

/** Illustrative records used only by the "sample" preview on the chart. */
export const SAMPLE_MARKS: ToothMark[] = [
  { id: "s1", fdi: 16, state: "filling_amalgam", layer: "existing", surfaces: ["occlusal", "mesial"], date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s2", fdi: 15, state: "caries", layer: "existing", surfaces: ["distal"], date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s3", fdi: 15, state: "filling_composite", layer: "proposed", surfaces: ["distal", "occlusal"], date: "2026-11-05", by: "دکتر نمونه" },
  { id: "s4", fdi: 11, state: "veneer", layer: "proposed", date: "2026-11-05", by: "دکتر نمونه" },
  { id: "s5", fdi: 21, state: "fracture", layer: "reported", surfaces: ["occlusal"], note: "لب‌پریدگی پس از ضربه", date: "2026-10-28", by: "مشاور" },
  { id: "s6", fdi: 26, state: "root_canal", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s7", fdi: 26, state: "crown", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s8", fdi: 28, state: "impacted", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s9", fdi: 36, state: "missing", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s10", fdi: 36, state: "implant", layer: "proposed", note: "ایمپلنت به‌جای دندان کشیده‌شده", date: "2026-11-05", by: "دکتر نمونه" },
  { id: "s11", fdi: 46, state: "periapical_lesion", layer: "referral", note: "آیا این دندان قابل نگهداری است؟", date: "2026-11-06", by: "دکتر نمونه" },
  { id: "s12", fdi: 46, state: "caries", layer: "existing", surfaces: ["occlusal", "buccal"], date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s13", fdi: 47, state: "sealant", layer: "completed", surfaces: ["occlusal"], date: "2026-11-20", by: "دکتر نمونه" },
  { id: "s14", fdi: 48, state: "partially_erupted", layer: "existing", date: "2026-11-02", by: "دکتر نمونه" },
  { id: "s15", fdi: 31, state: "mobility", layer: "existing", note: "لقی درجهٔ ۱", date: "2026-11-02", by: "دکتر نمونه" },
];
