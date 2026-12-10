import { layoutOcclusal, occlusalFissures, occlusalOutline } from "@/lib/chart-geometry";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const CLINIC_NAME = "کلینیک دندانپزشکی دریای نور";
export const CLINIC_SITE = "daryayenoorclinic.com";

export function Logo({ size = 44, className = "" }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${BASE}/logo.png`} alt="نشان کلینیک دریای نور" width={size} height={Math.round(size * 0.75)} className={className} />;
}

export function BetaTag({ onDark = false }: { onDark?: boolean }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${onDark ? "bg-white/15 text-gold-300" : "bg-gold-100 text-gold-600"}`}>نسخهٔ آزمایشی</span>;
}

/** The dental arches as a line drawing, used as the brand illustration. */
export function ArchDrawing({ className = "" }: { className?: string }) {
  const layout = layoutOcclusal("permanent");
  return (
    <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className={className} aria-hidden="true" fill="none">
      {layout.items.map((it) => (
        <g key={it.tooth.fdi} transform={`matrix(${it.ux} ${it.uy} ${it.vx} ${it.vy} ${it.cx} ${it.cy})`}>
          <path d={occlusalOutline(it.tooth, it.w, it.d)} stroke="currentColor" strokeWidth={1} />
          <path d={occlusalFissures(it.tooth, it.w, it.d)} stroke="currentColor" strokeWidth={0.7} opacity={0.6} strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}
