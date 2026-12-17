"use client";

interface Props<T extends string> {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}

/**
 * The sections of a page as a row of words over a hairline; the open one is underlined. On a phone
 * the row scrolls sideways instead of squeezing the words.
 */
export default function Tabs<T extends string>({ options, value, onChange, label, className = "" }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={`-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 ${className}`}>
      <div className="flex min-w-max gap-6 border-b border-line">
        {options.map(([id, text]) => (
          <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} className={`relative -mb-px whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[0.9375rem] transition-colors ${id === value ? "border-brand-600 font-semibold text-brand-700" : "border-transparent text-muted hover:text-ink"}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
