"use client";

import { Check, Star } from "lucide-react";
import { displayName, type User } from "@/lib/api";
import { formatToman } from "@/lib/format";

interface Props {
  doctors: User[];
  value: string[];
  lead?: string;
  onChange: (ids: string[], lead?: string) => void;
}

/**
 * The doctors of a case that already exists: the main doctor, and the consulting doctors
 * («پزشک مشاور») brought in beside them.
 */
export default function TeamPicker({ doctors, value, lead, onChange }: Props) {
  const toggle = (id: string) => {
    const next = value.includes(id) ? value.filter((x) => x !== id) : [...value, id];
    onChange(next, next.includes(lead ?? "") ? lead : next[0]);
  };
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {doctors.filter((d) => !d.disabledAt || value.includes(d.id)).map((d) => {
        const on = value.includes(d.id);
        const isLead = on && lead === d.id;
        return (
          <li key={d.id} className={`rounded-2xl border-[1.5px] transition-colors ${on ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
            <button type="button" aria-pressed={on} onClick={() => toggle(d.id)} className="flex w-full items-center gap-3 p-3.5 text-right">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px] transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-transparent"}`}>
                <Check size={14} strokeWidth={3} />
              </span>
              <span className="min-w-0">
                <span className="block font-bold">{displayName(d)}</span>
                <span className="block truncate text-sm text-muted">{d.specialty}</span>
                <span className="block text-xs text-muted">هزینهٔ مشاوره: {formatToman(d.fee ?? 0)}</span>
              </span>
            </button>
            {on && (
              <button type="button" aria-pressed={isLead} onClick={() => onChange(value, d.id)} className={`mx-3.5 mb-3 flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${isLead ? "bg-brand-600 text-white" : "bg-white text-muted ring-1 ring-line hover:text-brand-600"}`}>
                <Star size={12} className={isLead ? "fill-white" : ""} />
                {isLead ? "پزشک اصلی مشاوره" : "پزشک مشاور؛ انتخاب به‌عنوان پزشک اصلی"}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
