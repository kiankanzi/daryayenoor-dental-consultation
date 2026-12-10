import type { CSSProperties } from "react";
import { layoutOcclusal, occlusalFissures, occlusalOutline } from "@/lib/chart-geometry";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const CLINIC_NAME = "کلینیک دندانپزشکی دریای نور";
export const CLINIC_SHORT = "دریای نور";
export const CLINIC_SITE = "daryayenoorclinic.com";

export function Logo({ size = 44, className = "" }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${BASE}/logo.png`} alt="نشان کلینیک دریای نور" width={size} height={Math.round(size * 0.75)} className={className} />;
}

export function BetaTag() {
  return <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-700">آزمایشی</span>;
}

/** The dental arches as a line drawing that draws itself in, tooth by tooth. */
export function ArchDrawing({ className = "" }: { className?: string }) {
  const layout = layoutOcclusal("permanent");
  // draw from the front teeth outwards on both arches
  const order = [...layout.items].sort((a, b) => a.tooth.pos - b.tooth.pos);
  return (
    <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className={className} aria-hidden="true" fill="none">
      {order.map((it, i) => (
        <g key={it.tooth.fdi} transform={`matrix(${it.ux} ${it.uy} ${it.vx} ${it.vy} ${it.cx} ${it.cy})`} style={{ "--i": i } as CSSProperties}>
          <path d={occlusalOutline(it.tooth, it.w, it.d)} stroke="currentColor" strokeWidth={1.1} pathLength={1} className="draw" />
          <path d={occlusalFissures(it.tooth, it.w, it.d)} stroke="currentColor" strokeWidth={0.7} opacity={0.55} strokeLinecap="round" pathLength={1} className="draw" />
        </g>
      ))}
    </svg>
  );
}
