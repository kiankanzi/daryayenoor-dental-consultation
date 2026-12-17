import type { ComponentType, ReactNode, SVGProps } from "react";
import Link from "next/link";

/** A tooth outline in the same stroke style as the rest of the icon set. */
export function ToothIcon({ size = 24, ...rest }: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d="M12 4.6C10 3 5.5 3.2 5.5 7.6c0 2.9 1.1 4.4 1.6 7.3.4 2.4.6 6.1 2 6.1 1.6 0 1.2-4.8 2.9-4.8s1.3 4.8 2.9 4.8c1.4 0 1.6-3.7 2-6.1.5-2.9 1.6-4.4 1.6-7.3C18.5 3.2 14 3 12 4.6Z" />
    </svg>
  );
}

type Icon = ComponentType<{ size?: number; className?: string }>;

/** The top of a page: its name, one line on what it holds, and the page's own actions at the end. */
export function PageHeader({ title, text, children }: { title: ReactNode; text?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-[1.625rem] font-semibold sm:text-[1.875rem]">{title}</h1>
        {text && <p className="mt-1 max-w-2xl text-muted">{text}</p>}
      </div>
      {children && <div className="ms-auto flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  );
}

/**
 * A few plain counts at the top of a staff page, each a link to where it is counted. One bordered
 * block split by hairlines: numbers in plum and words, no icons.
 */
export function Figures({ items, className = "grid-cols-2 sm:grid-cols-3" }: { items: readonly (readonly [href: string, label: string, value: string])[]; className?: string }) {
  return (
    <section aria-label="آمار" className={`grid gap-px overflow-hidden rounded-2xl border border-line bg-line ${className}`}>
      {items.map(([href, label, value]) => (
        <Link key={label} href={href} className="bg-white px-4 py-4 transition-colors hover:bg-canvas sm:px-5 sm:py-5">
          <span className={`nums block font-semibold text-brand-700 ${value.length > 8 ? "text-lg leading-9 sm:text-xl" : "text-2xl leading-9 sm:text-[1.75rem]"}`}>{value}</span>
          <span className="mt-0.5 block text-[0.8125rem] leading-6 text-muted sm:text-sm">{label}</span>
        </Link>
      ))}
    </section>
  );
}

/** What a section looks like before it has any content: what will appear here and who adds it. */
/** `compact` is for an empty section inside a dashboard that has other content below it. */
export function EmptyState({ icon: IconC, title, text, compact }: { icon: Icon; title: string; text: string; compact?: boolean }) {
  return (
    <div className={`fade flex flex-col items-center px-4 text-center ${compact ? "py-6" : "py-12 sm:py-16"}`}>
      <span className={`grid place-items-center rounded-full bg-brand-50 text-brand-600 ${compact ? "h-11 w-11" : "h-14 w-14"}`}>
        <IconC size={compact ? 22 : 26} />
      </span>
      <p className={`font-medium ${compact ? "mt-2 text-base" : "mt-4 text-lg"}`}>{title}</p>
      <p className="mt-1 max-w-sm text-[0.9375rem] leading-7 text-muted">{text}</p>
    </div>
  );
}

/** `name` is what a screen reader announces when the visible label alone would be ambiguous, as in a list of rows. */
export function Switch({ checked, onChange, label, name }: { checked: boolean; onChange: (v: boolean) => void; label: string; name?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={name} onClick={() => onChange(!checked)} className="group flex items-center gap-2.5 text-[0.9375rem] text-muted hover:text-ink">
      <span className={`relative h-6 w-10 rounded-full transition-colors duration-200 ${checked ? "bg-brand-600" : "bg-edge"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-[inset-inline-start] duration-200 ease-(--ease-out) ${checked ? "start-[1.125rem]" : "start-0.5"}`} />
      </span>
      {label}
    </button>
  );
}
