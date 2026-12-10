"use client";

interface Props<T extends string> {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}

/** A switch between a few options, with a pill that slides to the chosen one. */
export default function Segmented<T extends string>({ options, value, onChange, label, className = "" }: Props<T>) {
  const index = Math.max(0, options.findIndex(([id]) => id === value));
  const share = 100 / options.length;
  return (
    <div role="group" aria-label={label} className={`relative grid rounded-xl bg-brand-50 p-1 ${className}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 rounded-lg bg-white shadow-sm transition-[inset-inline-start] duration-300 ease-(--ease-out)"
        style={{ width: `calc(${share}% - 0.25rem * 2 / ${options.length})`, insetInlineStart: `calc(0.25rem + ${index} * (100% - 0.5rem) / ${options.length})` }}
      />
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} className={`relative z-10 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-semibold sm:px-3.5 transition-colors ${id === value ? "text-brand-600" : "text-muted hover:text-ink"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}
