import { teethOf, isAnterior, type ChartDentition, type Tooth, type Surface, type Arch } from "./teeth";
import { frontalCrown, occlusalAnatomy, smoothPath } from "./tooth-anatomy";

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
        // rounded so that the server and the browser write exactly the same numbers
        const q = (n: number) => Math.round(n * 1e4) / 1e4;
        items.push({
          tooth: p.tooth,
          cx,
          cy,
          ux: q(ux),
          uy: q(uy),
          vx: q(vx),
          vy: q(vy),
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

/** Crown outline seen from above, in the tooth's own frame: x along the arch (distal +), y towards the cheek/lip. */
export function occlusalOutline(t: Tooth, w: number, d: number, sx = 1, sy = 1): string {
  return smoothPath(occlusalAnatomy(t).outline, true, w * sx, d * sy);
}

/** The developmental grooves that make each kind of tooth recognisable from above. */
export function occlusalFissures(t: Tooth, w: number, d: number): string {
  return occlusalAnatomy(t).grooves.map((g) => smoothPath(g, false, w, d)).join("");
}

export interface OcclusalDetail {
  cusps: { cx: number; cy: number; rx: number; ry: number }[];
  pits: { cx: number; cy: number }[];
  /** incisal edges, cusp ridges and the oblique ridge */
  ridges: string;
  /** the occlusal table inside the marginal ridges, on back teeth */
  table?: string;
}

/** Cusps, pits and ridges, drawn over the crown to give it its relief. */
export function occlusalDetail(t: Tooth, w: number, d: number): OcclusalDetail {
  const a = occlusalAnatomy(t);
  const m = Math.min(w, d);
  return {
    cusps: a.cusps.map(([x, y, k]) => ({ cx: r(x * w), cy: r(y * d), rx: r(k * m * 1.05), ry: r(k * m * 0.95) })),
    pits: a.pits.map(([x, y]) => ({ cx: r(x * w), cy: r(y * d) })),
    ridges: a.ridges.map((g) => smoothPath(g, false, w, d)).join(""),
    table: a.table ? occlusalOutline(t, w, d, a.table[0], a.table[1]) : undefined,
  };
}

/** The five recordable surfaces as shapes to be clipped by the crown outline. */
export function occlusalSurfaces(t: Tooth, w: number, d: number): Record<Surface, string> {
  const K = 3;
  const W = r(w * K);
  const D = r(d * K);
  const [sx, sy] = occlusalAnatomy(t).table ?? (isAnterior(t) ? [0.62, 0.3] : [0.5, 0.44]);
  return {
    mesial: `M0 0L${-W} ${-D}L${-W} ${D}Z`,
    distal: `M0 0L${W} ${-D}L${W} ${D}Z`,
    buccal: `M0 0L${-W} ${D}L${W} ${D}Z`,
    lingual: `M0 0L${-W} ${-D}L${W} ${-D}Z`,
    occlusal: occlusalOutline(t, w, d, sx * 0.92, sy * 0.92),
  };
}

/** The gum along one arch seen from above: a line through the teeth, drawn wide underneath them. */
export function occlusalGum(items: OcclusalItem[], arch: Arch): { path: string; width: number } {
  const teeth = items.filter((i) => i.tooth.arch === arch);
  const right = teeth.filter((i) => i.tooth.side === "right").sort((a, b) => b.tooth.pos - a.tooth.pos);
  const left = teeth.filter((i) => i.tooth.side === "left").sort((a, b) => a.tooth.pos - b.tooth.pos);
  const line = [...right, ...left];
  const width = line.reduce((s, i) => s + i.d, 0) / Math.max(1, line.length);
  return { path: line.length > 1 ? smoothPath(line.map((i) => [i.cx, i.cy]), false) : "", width: r(width * 1.32) };
}

/* ------------------------------------------------------------------ */
/* Frontal view                                                        */
/* ------------------------------------------------------------------ */

export interface FrontalShape {
  crown: string;
  root: string;
  /** palatal root of upper molars and premolars, drawn behind the buccal roots */
  backRoot?: string;
  /** the pulp chamber inside the crown */
  pulp: string;
  /** the root canals, from the pulp chamber to each root tip */
  canals: string[];
  apexes: [number, number][];
  w: number;
  h: number;
  rootLen: number;
  /** width at the neck of the tooth */
  neck: number;
  /** how far the neck line curves towards the root in the middle */
  dip: number;
}

/**
 * Crown and roots seen from the front, in the tooth's own frame: y = 0 is the neck of the tooth,
 * +y points to the biting edge, -y to the root tip; +x is mesial (towards the midline).
 */
export function frontalShape(t: Tooth, scale: number): FrontalShape {
  const w = t.width * scale;
  const h = t.crown * scale;
  const L = t.root * scale;
  const primary = t.dentition === "primary";
  const p = (x: number, y: number) => `${r(x)} ${r(y)}`;
  const shape = frontalCrown(t);
  const neck = w * shape.neck;
  const dip = h * shape.dip;
  // the outline round the biting edge, closed by the neck line curving towards the root
  // the outline starts and ends at the corners of the neck, wherever the shape puts them
  const edge = smoothPath(shape.points.map((q) => [Math.abs(q[1]) < 0.001 ? (Math.sign(q[0]) * shape.neck) / 2 : q[0], q[1], ...(q.length > 2 ? [1] : [])] as [number, number] | [number, number, 1]), false, w, h);
  const crown = `${edge}Q${p(0, -dip * 2)} ${p(neck / 2, 0)}Z`;

  // roots lean back (distally, -x) in their last third, as real roots do
  // a root keeps most of its width to halfway, then narrows to a rounded tip
  const single = (width: number, length: number, lean = 0, x0 = 0) =>
    `M${p(x0 + width / 2, 0)}C${p(x0 + width * 0.5, -length * 0.4)} ${p(x0 + width * 0.38 + lean * 0.6, -length * 0.78)} ${p(x0 + width * 0.13 + lean, -length * 0.97)}Q${p(x0 + lean, -length * 1.03)} ${p(x0 - width * 0.13 + lean, -length * 0.97)}C${p(x0 - width * 0.38 + lean * 0.6, -length * 0.78)} ${p(x0 - width * 0.5, -length * 0.4)} ${p(x0 - width / 2, 0)}Z`;
  // two roots sharing a trunk that divides at `fork` (distance from the neck)
  const double = (width: number, length: number, fork: number, spread: number, lean: number, back = 1) => {
    const ax = width * spread;
    const mesialTip = ax + lean;
    const distalTip = -ax + lean * 0.4;
    const distalLen = length * back;
    return {
      path: `M${p(width / 2, 0)}C${p(width * 0.56, -length * 0.42)} ${p(mesialTip + width * 0.24, -length * 0.9)} ${p(mesialTip + width * 0.08, -length * 0.99)}Q${p(mesialTip, -length * 1.02)} ${p(mesialTip - width * 0.1, -length * 0.98)}C${p(mesialTip - width * 0.16, -length * 0.8)} ${p(width * 0.12, -fork - (length - fork) * 0.3)} ${p(0, -fork)}C${p(-width * 0.12, -fork - (distalLen - fork) * 0.3)} ${p(distalTip + width * 0.16, -distalLen * 0.8)} ${p(distalTip + width * 0.1, -distalLen * 0.98)}Q${p(distalTip, -distalLen * 1.02)} ${p(distalTip - width * 0.08, -distalLen * 0.99)}C${p(distalTip - width * 0.24, -distalLen * 0.9)} ${p(-width * 0.56, -distalLen * 0.42)} ${p(-width / 2, 0)}Z`,
      apexes: [[mesialTip, -length], [distalTip, -distalLen]] as [number, number][],
    };
  };

  let root: string;
  let backRoot: string | undefined;
  let apexes: [number, number][];
  // primary molar roots flare outwards to make room for the tooth developing underneath
  const spread = primary ? 0.42 : 0.28;
  const lean = -neck * 0.12;

  if (t.roots === 1) {
    root = single(neck, L, lean);
    apexes = [[lean, -L]];
  } else if (t.fused) {
    // third molars: short roots, usually fused into one tapering mass
    root = single(neck * 0.96, L, lean * 1.4);
    apexes = [[lean * 1.4, -L]];
  } else if (t.group === "premolar") {
    // upper first premolar: a buccal root in front and a palatal one behind, dividing near the tip
    root = single(neck, L * 0.96, lean);
    backRoot = single(neck * 0.7, L, lean * 0.3, neck * 0.08);
    apexes = [[lean, -L * 0.96], [lean * 0.3 + neck * 0.08, -L]];
  } else if (t.roots === 2) {
    const two = double(neck, L, L * (primary ? 0.2 : 0.3), spread, lean, 0.94);
    root = two.path;
    apexes = two.apexes;
  } else {
    // upper molars: mesiobuccal and distobuccal roots in front, the long palatal root behind
    const buccal = L * 0.88;
    const two = double(neck, buccal, buccal * (primary ? 0.2 : 0.3), spread, lean, 0.9);
    root = two.path;
    backRoot = single(neck * 0.6, L, lean * 0.2);
    apexes = [...two.apexes, [lean * 0.2, -L]];
  }

  // the pulp: a chamber in the crown reaching up under each cusp, then a canal to every root tip
  const cw = neck * 0.26;
  const floor = -dip * 0.6;
  const horns = shape.horns.map((x) => [x * w * 0.62, h * 0.5] as [number, number]);
  const roof: [number, number][] = horns.length > 1 ? horns.flatMap(([x, y], i): [number, number][] => (i === 0 ? [[x, y]] : [[(horns[i - 1][0] + x) / 2, y * 0.82], [x, y]])) : horns;
  const pulpPoints: [number, number][] = [[cw, floor], [cw * 1.25, h * 0.2], ...roof, [-cw * 1.25, h * 0.2], [-cw, floor]];
  const pulp = smoothPath(pulpPoints.map(([x, y]) => [x, y]), true);
  const canals = apexes.map(([ax, ay]) => `M${p(ax * 0.3, floor)}C${p(ax * 0.55, ay * 0.4)} ${p(ax * 0.9, ay * 0.78)} ${p(ax * 0.98, ay * 0.96)}`);

  return { crown, root, backRoot, pulp, canals, apexes, w, h, rootLen: L, neck, dip };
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

/**
 * The gum along one arch seen from the front: it covers the necks of the roots and rises to a point
 * between each pair of teeth. Drawn over the roots and under the crowns.
 */
export function frontalGum(layout: FrontalLayout, arch: Arch): string {
  const teeth = layout.items.filter((i) => i.tooth.arch === arch).sort((a, b) => a.x - b.x);
  if (teeth.length === 0) return "";
  const dir = teeth[0].dir;
  const margin: [number, number, 1?][] = [];
  const top: [number, number][] = [];
  teeth.forEach((it, i) => {
    const s = it.shape;
    const left = it.x - s.w / 2;
    const right = it.x + s.w / 2;
    // the papilla between two teeth reaches a little way down between the crowns
    const papilla = (y: number, h: number) => y + dir * h * 0.2;
    if (i === 0) margin.push([left - 3, papilla(it.y, s.h)]);
    margin.push([it.x, it.y - dir * s.dip * 0.7]);
    const next = teeth[i + 1];
    const between = next ? (right + next.x - next.shape.w / 2) / 2 : right + 3;
    margin.push([between, papilla(next ? (it.y + next.y) / 2 : it.y, next ? Math.min(s.h, next.shape.h) : s.h), 1]);
    top.push([it.x, it.y - dir * s.rootLen * 0.46]);
  });
  const first = margin[0];
  const last = margin[margin.length - 1];
  const upper = [[last[0], top[top.length - 1][1]], ...top.slice().reverse(), [first[0], top[0][1]]] as [number, number][];
  const edge = smoothPath(margin.map((m) => (m[2] ? [m[0], m[1], 1] : [m[0], m[1]])) as ([number, number] | [number, number, 1])[], false);
  const back = smoothPath(upper, false).replace(/^M/, "L");
  return `${edge}${back}Z`;
}
