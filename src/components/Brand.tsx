const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const CLINIC_NAME = "کلینیک دندانپزشکی دریای نور";
export const CLINIC_SHORT = "دریای نور";
export const CLINIC_SITE = "daryayenoorclinic.com";

/**
 * The clinic's mark, drawn inline so it needs no download: five plum facets of a gem between two
 * gold wings. `tone="light"` draws it for a dark background.
 */
export function Logo({ size = 44, className = "", tone = "colour", title = "نشان کلینیک دریای نور" }: { size?: number; className?: string; tone?: "colour" | "light"; title?: string | null }) {
  const plum = tone === "light" ? "#FBF8F3" : "#7A238C";
  return (
    <svg viewBox="0 12 80 40" width={size} height={size / 2} className={className} role={title ? "img" : undefined} aria-label={title ?? undefined} aria-hidden={title ? undefined : true}>
      <g fill={plum}>
        <path d="M16 13h19l-9.5 12.2z" />
        <path d="M45 13h19l-9.5 12.2z" />
        <path d="M40 12.6 50.6 25H29.4z" />
        <path d="M27 29h11l-4.9 18.6z" />
        <path d="M53 29H42l4.9 18.6z" />
      </g>
      <g fill="#E0C189">
        <path d="M0 22.5C3.6 20.2 7.1 17.3 10.5 14.7c5 3.9 8.5 7.3 11 11.3 4 6.5 6.9 14 7.4 24.2C26.5 42.5 21.5 35.5 14 30 9.5 26.6 4.5 23.8 0 22.5z" />
        <path d="M80 22.5C76.4 20.2 72.9 17.3 69.5 14.7c-5 3.9-8.5 7.3-11 11.3-4 6.5-6.9 14-7.4 24.2C53.5 42.5 58.5 35.5 66 30c4.5-3.4 9.5-6.2 14-7.5z" />
      </g>
    </svg>
  );
}

/**
 * The dental arches as a line drawing that draws itself in, tooth by tooth: mauve on a light
 * background, gold (`tone="light"`) on the dark one. It is a file (public/arch.svg and
 * public/arch-light.svg, made from the chart's own geometry by scripts/make-arch-svg.js) so that
 * the sign-in page does not carry the chart's code; it only loads where it is shown.
 */
export function ArchDrawing({ className = "", tone = "colour" }: { className?: string; tone?: "colour" | "light" }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${BASE}/${tone === "light" ? "arch-light" : "arch"}.svg`} alt="" aria-hidden="true" loading="lazy" decoding="async" className={className} />;
}
