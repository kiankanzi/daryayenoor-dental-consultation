// Treatments a dentist can put in a treatment plan.
// `state` is how the treatment is drawn on the tooth chart; `tooth` says whether a tooth must be named.

export interface Treatment {
  id: string;
  label: string;
  state?: string;
  tooth: boolean;
}

export const TREATMENTS: Treatment[] = [
  { id: "filling_composite", label: "ترمیم کامپوزیت", state: "filling_composite", tooth: true },
  { id: "filling_amalgam", label: "ترمیم آمالگام", state: "filling_amalgam", tooth: true },
  { id: "root_canal", label: "درمان ریشه (عصب‌کشی)", state: "root_canal", tooth: true },
  { id: "post_core", label: "پست و کور", state: "post_core", tooth: true },
  { id: "crown", label: "روکش", state: "crown", tooth: true },
  { id: "veneer", label: "لمینت / ونیر", state: "veneer", tooth: true },
  { id: "inlay_onlay", label: "اینله / آنله", state: "inlay_onlay", tooth: true },
  { id: "extraction", label: "کشیدن دندان", state: "missing", tooth: true },
  { id: "surgical_extraction", label: "جراحی دندان نهفته", state: "missing", tooth: true },
  { id: "implant", label: "ایمپلنت", state: "implant", tooth: true },
  { id: "bridge", label: "بریج", state: "bridge_abutment", tooth: true },
  { id: "sealant", label: "فیشورسیلانت", state: "sealant", tooth: true },
  { id: "denture", label: "دندان مصنوعی متحرک", tooth: false },
  { id: "orthodontic", label: "ارتودنسی", tooth: false },
  { id: "scaling", label: "جرم‌گیری و بروساژ", tooth: false },
  { id: "gum", label: "درمان لثه", tooth: false },
  { id: "bleaching", label: "سفید کردن دندان", tooth: false },
  { id: "other", label: "سایر", tooth: false },
];

export const TREATMENT_BY_ID: Record<string, Treatment> = Object.fromEntries(TREATMENTS.map((t) => [t.id, t]));
