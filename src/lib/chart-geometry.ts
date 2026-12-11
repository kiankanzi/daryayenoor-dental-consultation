import { teethOf, isAnterior, type ChartDentition, type Tooth, type Surface, type Arch } from "./teeth";

// Geometry for the two chart views. Everything is derived from the tooth dimensions in teeth.ts,
// so the same code draws permanent and primary dentitions.
// Both views use the dentist's convention: the patient's right is on the left of the screen.

const r = (n: number) => Math.round(n * 100) / 100;

/* ------------------------------------------------------------------ */
/* Occlusal (top-down) view                                            */
/* ------------------------------------------------------------------ */

export interface OcclusalItem {
  tooth: Tooth;
  cx: number;
  cy: number;
  /** unit vector along the arch, pointing away from the midline (distal) */
  ux: number;
  uy: number;
  /** unit vector pointing out of the arch (towards lips / cheek) */
  vx: number;
  vy: number;
  w: number;
  d: number;
  labelX: number;
  labelY: number;
}

export interface OcclusalLayout {
  items: OcclusalItem[];
  width: number;
  height: number;
  upperLabelY: number;
  lowerLabelY: number;
}

/** One side of an arch: a truncated ellipse whose length equals the summed tooth widths. */
function archSide(teeth: Tooth[], scale: number, depthRatio: number, tMax: number) {
  const N = 600;
  const ts: number[] = [];
  const len: number[] = [];
  let acc = 0;
  let px = 0;
  let py = 0;
  for (let i = 0; i <= N; i++) {
    const t = (tMax * i) / N;
    const x = Math.sin(t);
    const y = depthRatio * (1 - Math.cos(t));
    if (i > 0) acc += Math.hypot(x - px, y - py);
    ts.push(t);
    len.push(acc);
    px = x;
    py = y;
  }
  const total = teeth.reduce((s, t) => s + t.width, 0) * scale;
  const k = total / acc;
  const tAt = (a: number) => {
    const target = a / k;
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (len[mid] < target) lo = mid;
      else hi = mid;
    }
    const span = len[hi] - len[lo] || 1;
    return ts[lo] + ((target - len[lo]) / span) * (ts[hi] - ts[lo]);
  };
  let start = 0;
  return teeth.map((tooth) => {
    const w = tooth.width * scale;
    const t = tAt(start + w / 2);
    start += w;
    const tx = Math.cos(t);
    const ty = depthRatio * Math.sin(t);
    const tl = Math.hypot(tx, ty);
    return {
      tooth,
      x: k * Math.sin(t),
      y: k * depthRatio * (1 - Math.cos(t)),
      ux: tx / tl,
      uy: ty / tl,
      w,
      d: tooth.depth * scale,
    };
  });
}

/** `teeth` is needed for a mixed dentition, whose set of teeth depends on the child. */
export function layoutOcclusal(dentition: ChartDentition, teeth: Tooth[] = teethOf(dentition === "mixed" ? "permanent" : dentition)): OcclusalLayout {
  const scale = dentition === "permanent" ? 4.5 : dentition === "mixed" ? 5.2 : 6.4;
  const shape: Record<Arch, [number, number]> =
    dentition === "permanent" ? { upper: [1.62, 1.36], lower: [1.5, 1.34] } : dentition === "mixed" ? { upper: [1.5, 1.38], lower: [1.4, 1.36] } : { upper: [1.18, 1.42], lower: [1.1, 1.4] };
  const labelGap = 13;
  const items: OcclusalItem[] = [];
  const extent: Record<Arch, number> = { upper: 0, lower: 0 };

  for (const arch of ["upper", "lower"] as Arch[]) {
    const [ratio, tMax] = shape[arch];
    for (const side of ["right", "left"] as const) {
      const quadrant = teeth.filter((t) => t.arch === arch && t.side === side).sort((a, b) => a.pos - b.pos);
      for (const p of archSide(quadrant, scale, ratio, tMax)) {
        const sx = side === "left" ? 1 : -1; // patient's left is drawn on the right
        const sy = arch === "upper" ? 1 : -1; // the lower arch is the upper one flipped
        const ux = p.ux * sx;
        const uy = p.uy * sy;
        // outward normal of the +x/+y case is (uy, -ux); mirror it the same way
        const vx = p.uy * sx;
        const vy = -p.ux * sy;
        const cx = p.x * sx;
        const cy = p.y * sy;
        extent[arch] = Math.max(extent[arch], Math.abs(cy) + p.w / 2);
        items.push({
          tooth: p.tooth,
          cx,
          cy,
          ux,
          uy,
          vx,
          vy,
          w: p.w,
          d: p.d,
          labelX: cx + vx * (p.d / 2 + labelGap),
          labelY: cy + vy * (p.d / 2 + labelGap),
        });
      }
    }
  }

  const halfWidth = Math.max(...items.map((i) => Math.abs(i.labelX))) + 16;
  const top = 34;
  const gap = 30; // space between the back teeth of the two arches
  const upperOffset = top + Math.max(...items.filter((i) => i.tooth.arch === "upper").map((i) => i.d / 2)) + labelGap;
  const lowerOffset = upperOffset + extent.upper + gap + extent.lower;
  for (const it of items) {
    const dy = it.tooth.arch === "upper" ? upperOffset : lowerOffset;
    it.cx = r(it.cx + halfWidth);
    it.cy = r(it.cy + dy);
    it.labelX = r(it.labelX + halfWidth);
    it.labelY = r(it.labelY + dy);
  }
  const height = lowerOffset + Math.max(...items.filter((i) => i.tooth.arch === "lower").map((i) => i.d / 2)) + labelGap + top;
  return { items, width: r(halfWidth * 2), height: r(height), upperLabelY: 14, lowerLabelY: r(height - 8) };
}

/** Crown outline seen from above, in the tooth's own frame: x along the arch, y towards the cheek/lip. */
export function occlusalOutline(t: Tooth, w: number, d: number, sx = 1, sy = 1): string {
  const [n, taper] =
    t.group === "incisor" ? [2.5, 0.42] : t.group === "canine" ? [2.2, 0.34] : t.group === "premolar" ? [2.3, 0.12] : [3.4, t.arch === "upper" ? 0.07 : 0.02];
  const steps = 56;
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    const c = Math.cos(a);
    const s = Math.sin(a);
    let x = (w / 2) * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const y = (d / 2) * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    // crowns narrow towards the tongue/palate, most clearly on front teeth
    if (y < 0) x *= 1 - taper * Math.pow(-y / (d / 2), 1.4);
    pts.push(`${r(x * sx)} ${r(y * sy)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** Grooves and edges that make each tooth type recognisable from above. */
export function occlusalFissures(t: Tooth, w: number, d: number): string {
  const p = (x: number, y: number) => `${r(x * w)} ${r(y * d)}`;
  switch (t.group) {
    case "incisor":
      return `M${p(-0.33, 0.12)}Q${p(0, 0.26)} ${p(0.33, 0.12)}`;
    case "canine":
      return `M${p(-0.3, 0.02)}L${p(0, 0.16)}L${p(0.3, 0.02)}`;
    case "premolar":
      return `M${p(-0.24, 0)}L${p(0.24, 0)}M${p(-0.32, 0.1)}L${p(-0.24, 0)}L${p(-0.32, -0.1)}M${p(0.32, 0.1)}L${p(0.24, 0)}L${p(0.32, -0.1)}`;
    case "molar":
      return t.arch === "upper"
        ? `M${p(-0.3, 0.02)}L${p(0.3, -0.02)}M${p(-0.06, 0.3)}L${p(-0.04, 0.02)}M${p(0.1, -0.3)}L${p(0.08, -0.02)}M${p(-0.3, 0.02)}L${p(-0.36, 0.12)}M${p(0.3, -0.02)}L${p(0.36, -0.12)}`
        : `M${p(-0.32, 0)}L${p(0.32, 0)}M${p(-0.1, 0.3)}L${p(-0.1, -0.3)}M${p(0.14, 0.3)}L${p(0.14, 0)}`;
  }
}

/** The five recordable surfaces as shapes to be clipped by the crown outline. */
export function occlusalSurfaces(t: Tooth, w: number, d: number): Record<Surface, string> {
  const K = 3;
  const W = r(w * K);
  const D = r(d * K);
  const [sx, sy] = isAnterior(t) ? [0.62, 0.3] : [0.5, 0.44];
  return {
    mesial: `M0 0L${-W} ${-D}L${-W} ${D}Z`,
    distal: `M0 0L${W} ${-D}L${W} ${D}Z`,
    buccal: `M0 0L${-W} ${D}L${W} ${D}Z`,
    lingual: `M0 0L${-W} ${-D}L${W} ${-D}Z`,
    occlusal: occlusalOutline(t, w, d, sx, sy),
  };
}

/* ------------------------------------------------------------------ */
/* Frontal view                                                        */
/* ------------------------------------------------------------------ */

export interface FrontalShape {
  crown: string;
  root: string;
  /** palatal root of upper molars, drawn behind the two buccal roots */
  backRoot?: string;
  apexes: [number, number][];
  w: number;
  h: number;
  rootLen: number;
  /** width at the neck of the tooth */
  neck: number;
}

/**
 * Crown and roots seen from the front, in the tooth's own frame:
 * y = 0 is the gum line, +y points to the biting edge, -y to the root tip.
 */
export function frontalShape(t: Tooth, scale: number): FrontalShape {
  const w = t.width * scale;
  const h = t.crown * scale;
  const L = t.root * scale;
  const primary = t.dentition === "primary";
  const p = (x: number, y: number) => `${r(x)} ${r(y)}`;
  let crown: string;
  let neck: number;

  if (t.group === "incisor") {
    neck = w * 0.7;
    const c = w * 0.2;
    crown = `M${p(-neck / 2, 0)}C${p(-w / 2, h * 0.3)} ${p(-w / 2, h * 0.8)} ${p(-w / 2 + c, h)}L${p(w / 2 - c, h)}C${p(w / 2, h * 0.8)} ${p(w / 2, h * 0.3)} ${p(neck / 2, 0)}Q${p(0, -h * 0.13)} ${p(-neck / 2, 0)}Z`;
  } else if (t.group === "canine") {
    neck = w * 0.7;
    crown = `M${p(-neck / 2, 0)}C${p(-w / 2, h * 0.25)} ${p(-w / 2, h * 0.58)} ${p(-w * 0.43, h * 0.74)}Q${p(-w * 0.16, h * 0.96)} ${p(0, h)}Q${p(w * 0.16, h * 0.96)} ${p(w * 0.43, h * 0.74)}C${p(w / 2, h * 0.58)} ${p(w / 2, h * 0.25)} ${p(neck / 2, 0)}Q${p(0, -h * 0.13)} ${p(-neck / 2, 0)}Z`;
  } else if (t.group === "premolar") {
    neck = w * 0.72;
    crown = `M${p(-neck / 2, 0)}C${p(-w / 2, h * 0.22)} ${p(-w / 2, h * 0.66)} ${p(-w * 0.42, h * 0.84)}Q${p(-w * 0.2, h * 0.98)} ${p(0, h)}Q${p(w * 0.2, h * 0.98)} ${p(w * 0.42, h * 0.84)}C${p(w / 2, h * 0.66)} ${p(w / 2, h * 0.22)} ${p(neck / 2, 0)}Q${p(0, -h * 0.1)} ${p(-neck / 2, 0)}Z`;
  } else {
    neck = w * (primary ? 0.76 : 0.84);
    crown = `M${p(-neck / 2, 0)}C${p(-w / 2, h * 0.2)} ${p(-w / 2, h * 0.7)} ${p(-w * 0.45, h * 0.86)}Q${p(-w * 0.32, h * 1.02)} ${p(-w * 0.23, h)}Q${p(-w * 0.08, h * 0.97)} ${p(0, h * 0.86)}Q${p(w * 0.08, h * 0.97)} ${p(w * 0.23, h)}Q${p(w * 0.32, h * 1.02)} ${p(w * 0.45, h * 0.86)}C${p(w / 2, h * 0.7)} ${p(w / 2, h * 0.2)} ${p(neck / 2, 0)}Q${p(0, -h * 0.07)} ${p(-neck / 2, 0)}Z`;
  }

  const single = (width: number, length: number, lean = 0) =>
    `M${p(-width / 2, 0)}C${p(-width * 0.5, -length * 0.55)} ${p(-width * 0.3 + lean, -length * 0.99)} ${p(lean, -length)}C${p(width * 0.3 + lean, -length * 0.99)} ${p(width * 0.5, -length * 0.55)} ${p(width / 2, 0)}Z`;

  // two roots sharing a trunk that divides at `fork` (distance from the gum line)
  const double = (width: number, length: number, fork: number, spread: number) => {
    const ax = width * spread;
    return `M${p(-width / 2, 0)}C${p(-width * 0.56, -length * 0.45)} ${p(-ax - width * 0.2, -length * 0.98)} ${p(-ax, -length)}C${p(-ax + width * 0.16, -length * 0.98)} ${p(-width * 0.1, -fork - (length - fork) * 0.5)} ${p(0, -fork)}C${p(width * 0.1, -fork - (length - fork) * 0.5)} ${p(ax - width * 0.16, -length * 0.98)} ${p(ax, -length)}C${p(ax + width * 0.2, -length * 0.98)} ${p(width * 0.56, -length * 0.45)} ${p(width / 2, 0)}Z`;
  };

  let root: string;
  let backRoot: string | undefined;
  let apexes: [number, number][];
  // primary molar roots flare outwards to make room for the tooth developing underneath
  const spread = primary ? 0.44 : 0.3;

  if (t.roots === 1) {
    root = single(neck, L);
    apexes = [[0, -L]];
  } else if (t.fused) {
    // third molars: short roots, usually fused into one tapering mass
    root = t.roots === 2 ? double(neck, L, L * 0.62, 0.2) : single(neck, L, neck * 0.08);
    apexes = t.roots === 2 ? [[-neck * 0.2, -L], [neck * 0.2, -L]] : [[neck * 0.08, -L]];
  } else if (t.group === "premolar") {
    // upper first premolar: buccal and palatal root dividing in the apical half
    root = double(neck, L, L * 0.55, 0.2);
    apexes = [[-neck * 0.2, -L], [neck * 0.2, -L]];
  } else if (t.roots === 2) {
    root = double(neck, L, L * (primary ? 0.22 : 0.3), spread);
    apexes = [[-neck * spread, -L], [neck * spread, -L]];
  } else {
    const buccal = L * 0.9;
    root = double(neck, buccal, buccal * (primary ? 0.22 : 0.32), spread);
    backRoot = single(neck * 0.62, L);
    apexes = [[-neck * spread, -buccal], [neck * spread, -buccal], [0, -L]];
  }

  return { crown, root, backRoot, apexes, w, h, rootLen: L, neck };
}

export interface FrontalItem {
  tooth: Tooth;
  x: number;
  /** y of the gum line */
  y: number;
  /** +1 when the crown points down (upper jaw), -1 when it points up */
  dir: 1 | -1;
  shape: FrontalShape;
}

export interface FrontalLayout {
  items: FrontalItem[];
  width: number;
  height: number;
  planeY: number;
  upperLabelY: number;
  lowerLabelY: number;
  scale: number;
}

export function layoutFrontal(dentition: ChartDentition, teeth: Tooth[] = teethOf(dentition === "mixed" ? "permanent" : dentition)): FrontalLayout {
  const scale = dentition === "permanent" ? 5 : dentition === "mixed" ? 5.6 : 6.6;
  const between = 1.4; // contact gap between neighbours
  const bite = 7; // half the gap between upper and lower biting edges
  const label = 24;
  const tallest = (arch: Arch) => Math.max(...teeth.filter((t) => t.arch === arch).map((t) => (t.crown + t.root) * scale));
  const planeY = label + tallest("upper") + bite + 6;
  const items: FrontalItem[] = [];
  let half = 0;

  for (const arch of ["upper", "lower"] as Arch[]) {
    for (const side of ["right", "left"] as const) {
      let edge = between / 2;
      for (const tooth of teeth.filter((t) => t.arch === arch && t.side === side).sort((a, b) => a.pos - b.pos)) {
        const shape = frontalShape(tooth, scale);
        const x = (edge + shape.w / 2) * (side === "left" ? 1 : -1);
        edge += shape.w + between;
        half = Math.max(half, edge);
        const dir = arch === "upper" ? 1 : -1;
        items.push({ tooth, x, y: r(planeY - dir * (bite + shape.h)), dir, shape });
      }
    }
  }
  const pad = 14;
  for (const it of items) it.x = r(it.x + half + pad);
  const height = planeY + bite + tallest("lower") + label + 6;
  return { items, width: r((half + pad) * 2), height: r(height), planeY: r(planeY), upperLabelY: 15, lowerLabelY: r(height - 7), scale };
}
