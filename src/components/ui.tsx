import type { ComponentType, ReactNode, SVGProps } from "react";

/** A tooth outline in the same stroke style as the rest of the icon set. */
export function ToothIcon({ size = 24, ...rest }: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d="M12 4.6C10 3 5.5 3.2 5.5 7.6c0 2.9 1.1 4.4 1.6 7.3.4 2.4.6 6.1 2 6.1 1.6 0 1.2-4.8 2.9-4.8s1.3 4.8 2.9 4.8c1.4 0 1.6-3.7 2-6.1.5-2.9 1.6-4.4 1.6-7.3C18.5 3.2 14 3 12 4.6Z" />
    </svg>
  );
}

type Icon = ComponentType<{ size?: number; className?: string }>;

export function PageHeader({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">{title}</h1>
        {text && <p className="mt-1 text-muted">{text}</p>}
      </div>
      {children && <div className="mr-auto flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  );
}

/** What a section looks like before it has any content: what will appear here and who adds it. */
/** `compact` is for an empty section inside a dashboard that has other content below it. */
export function EmptyState({ icon: IconC, title, text, compact }: { icon: Icon; title: string; text: string; compact?: boolean }) {
  return (
    <div className={`fade flex flex-col items-center px-4 text-center ${compact ? "py-6" : "py-12 sm:py-16"}`}>
      <span className={`grid place-items-center rounded-full bg-brand-50 text-brand-500 ${compact ? "h-12 w-12 ring-4 ring-brand-50/50" : "h-16 w-16 ring-8 ring-brand-50/50"}`}>
        <IconC size={compact ? 20 : 26} />
      </span>
      <p className={`font-bold ${compact ? "mt-3 text-base" : "mt-5 text-lg"}`}>{title}</p>
      <p className="mt-1 max-w-sm text-sm leading-7 text-muted">{text}</p>
    </div>
  );
}

/** `name` is what a screen reader announces when the visible label alone would be ambiguous, as in a list of rows. */
export function Switch({ checked, onChange, label, name }: { checked: boolean; onChange: (v: boolean) => void; label: string; name?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={name} onClick={() => onChange(!checked)} className="group flex items-center gap-2.5 text-sm font-semibold text-muted hover:text-ink">
      <span className={`relative h-6 w-10 rounded-full transition-colors duration-300 ${checked ? "bg-brand-600" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-[inset-inline-start] duration-300 ease-(--ease-out) ${checked ? "start-[1.125rem]" : "start-0.5"}`} />
      </span>
      {label}
    </button>
  );
}
