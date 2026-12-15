import type { Tooth } from "./teeth";

// The shapes of the teeth, by kind, for the two chart views. Coordinates are fractions of the
// tooth's size, so every tooth of a kind shares one drawing and teeth.ts sets the proportions.
//
// Seen from above (occlusal): x runs along the arch, -0.5 mesial (towards the midline) to +0.5
// distal; y runs across it, -0.5 lingual or palatal (towards the tongue) to +0.5 buccal or labial
// (towards the cheek or lips).
// Seen from the front (frontal): x runs across the tooth, +0.5 mesial to -0.5 distal; y is 0 at
// the neck of the tooth and 1 at the biting edge.

/** A point; a third value of 1 makes it a sharp corner instead of part of a curve. */
type P = [number, number] | [number, number, 1];

const r = (n: number) => Math.round(n * 100) / 100;

/** A smooth path through the points (Catmull-Rom made into cubic curves). */
export function smoothPath(points: P[], closed: boolean, scaleX = 1, scaleY = 1, k = 1 / 6): string {
  const n = points.length;
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const xy = (p: P) => `${r(p[0] * scaleX)} ${r(p[1] * scaleY)}`;
  let d = `M${xy(points[0])}`;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    // a sharp point keeps its control points on itself
    const k1 = p1[2] ? 0 : k;
    const k2 = p2[2] ? 0 : k;
    const c1: P = [p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1];
    const c2: P = [p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2];
    d += `C${xy(c1)} ${xy(c2)} ${xy(p2)}`;
  }
  return closed ? `${d}Z` : d;
}

/* ------------------------------------------------------------------ */
/* Seen from above                                                     */
/* ------------------------------------------------------------------ */

export interface OcclusalAnatomy {
  outline: P[];
  /** cusp tips and the cingulum of front teeth: x, y, radius */
  cusps: [number, number, number][];
  /** developmental grooves, each a line through points */
  grooves: P[][];
  /** pits where grooves meet */
  pits: [number, number][];
  /** ridges drawn as light lines: the incisal edge, cusp ridges, the oblique ridge */
  ridges: P[][];
  /** the occlusal table, inside the marginal ridges, as a share of the outline (back teeth) */
  table?: [number, number];
}

const A: Record<string, OcclusalAnatomy> = {
  // upper central incisor: broad labial arc, sides converging to the cingulum
  U1: {
    outline: [[-0.5, 0.22], [-0.36, 0.42], [-0.1, 0.5], [0.2, 0.48], [0.44, 0.36], [0.5, 0.16], [0.4, -0.08], [0.2, -0.32], [0.04, -0.48], [-0.12, -0.47], [-0.28, -0.3], [-0.44, -0.04]],
    cusps: [[-0.02, -0.33, 0.15]],
    grooves: [],
    pits: [[-0.02, -0.16]],
    ridges: [[[-0.42, 0.26], [0, 0.34], [0.42, 0.24]], [[-0.38, 0.16], [-0.2, -0.16], [-0.08, -0.32]], [[0.36, 0.12], [0.2, -0.16], [0.06, -0.32]]],
  },
  U2: {
    outline: [[-0.5, 0.18], [-0.34, 0.42], [-0.05, 0.5], [0.24, 0.46], [0.46, 0.3], [0.48, 0.06], [0.36, -0.2], [0.16, -0.42], [-0.04, -0.5], [-0.24, -0.4], [-0.42, -0.16]],
    cusps: [[-0.02, -0.32, 0.16]],
    grooves: [],
    pits: [[-0.02, -0.13]],
    ridges: [[[-0.38, 0.24], [0, 0.32], [0.36, 0.22]], [[-0.34, 0.12], [-0.18, -0.16], [-0.08, -0.3]], [[0.32, 0.1], [0.18, -0.16], [0.06, -0.3]]],
  },
  // lower incisors: narrow along the arch, a straight edge
  L1: {
    outline: [[-0.5, 0.18], [-0.4, 0.42], [0, 0.5], [0.4, 0.42], [0.5, 0.18], [0.46, -0.14], [0.28, -0.4], [0, -0.5], [-0.28, -0.4], [-0.46, -0.14]],
    cusps: [[0, -0.3, 0.14]],
    grooves: [],
    pits: [],
    ridges: [[[-0.42, 0.14], [0, 0.17], [0.42, 0.14]]],
  },
  // canines: one cusp tip with its two ridges and a lingual ridge
  U3: {
    outline: [[-0.5, 0.06], [-0.34, 0.38], [-0.06, 0.5], [0.2, 0.44], [0.42, 0.22], [0.5, -0.02], [0.36, -0.26], [0.14, -0.46], [-0.1, -0.48], [-0.32, -0.3], [-0.46, -0.12]],
    cusps: [[-0.03, 0.12, 0.2], [0, -0.36, 0.12]],
    grooves: [],
    pits: [[-0.2, -0.12], [0.16, -0.14]],
    ridges: [[[-0.46, 0.04], [-0.03, 0.15, 1], [0.46, 0]], [[-0.03, 0.12], [-0.01, -0.12], [0, -0.32]]],
  },
  L3: {
    outline: [[-0.5, 0.08], [-0.36, 0.4], [-0.04, 0.5], [0.24, 0.44], [0.44, 0.22], [0.5, -0.04], [0.34, -0.3], [0.1, -0.48], [-0.16, -0.46], [-0.38, -0.26]],
    cusps: [[-0.04, 0.14, 0.2], [0, -0.34, 0.11]],
    grooves: [],
    pits: [],
    ridges: [[[-0.46, 0.06], [-0.04, 0.17, 1], [0.46, 0.02]], [[-0.04, 0.14], [-0.02, -0.12], [0, -0.3]]],
  },
  // premolars: a buccal and a lingual cusp across a central groove
  U4: {
    outline: [[-0.5, 0.1], [-0.4, 0.38], [-0.12, 0.5], [0.14, 0.5], [0.4, 0.38], [0.5, 0.1], [0.46, -0.2], [0.3, -0.42], [0, -0.5], [-0.3, -0.42], [-0.47, -0.18], [-0.46, -0.04]],
    cusps: [[0, 0.22, 0.27], [0.02, -0.24, 0.23]],
    grooves: [[[-0.34, 0.02], [-0.12, -0.02], [0.12, -0.02], [0.34, 0.02]], [[-0.34, 0.02], [-0.48, 0.03]]],
    pits: [[-0.32, 0.02], [0.32, 0.02]],
    ridges: [],
    table: [0.68, 0.6],
  },
  U5: {
    outline: [[-0.5, 0.1], [-0.4, 0.4], [-0.12, 0.5], [0.14, 0.5], [0.4, 0.4], [0.5, 0.1], [0.48, -0.2], [0.32, -0.42], [0, -0.5], [-0.32, -0.42], [-0.48, -0.2]],
    cusps: [[0, 0.22, 0.25], [0, -0.23, 0.24]],
    grooves: [[[-0.24, 0], [0, -0.02], [0.24, 0]]],
    pits: [[-0.26, 0], [0.26, 0]],
    ridges: [],
    table: [0.68, 0.6],
  },
  L4: {
    outline: [[-0.5, 0.08], [-0.38, 0.38], [-0.1, 0.5], [0.14, 0.5], [0.38, 0.38], [0.5, 0.08], [0.38, -0.24], [0.16, -0.44], [-0.14, -0.44], [-0.38, -0.24]],
    cusps: [[0, 0.16, 0.3], [0, -0.3, 0.13]],
    grooves: [[[-0.26, -0.08], [0, -0.12], [0.24, -0.06]], [[-0.18, -0.12], [-0.3, -0.36]]],
    pits: [[-0.24, -0.07], [0.22, -0.06]],
    ridges: [[[-0.06, 0.06], [0, -0.2]]],
    table: [0.66, 0.56],
  },
  L5: {
    outline: [[-0.5, 0.12], [-0.4, 0.4], [-0.12, 0.5], [0.14, 0.5], [0.4, 0.4], [0.5, 0.12], [0.48, -0.22], [0.32, -0.44], [0, -0.5], [-0.32, -0.44], [-0.48, -0.22]],
    cusps: [[0, 0.2, 0.27], [-0.18, -0.26, 0.18], [0.2, -0.26, 0.15]],
    grooves: [[[-0.32, 0], [0, -0.06], [0.32, 0]], [[0, -0.06], [0.02, -0.24], [0.03, -0.44]]],
    pits: [[-0.3, 0], [0, -0.06], [0.3, 0]],
    ridges: [],
    table: [0.7, 0.62],
  },
  // upper molars: two buccal cusps, a large mesiopalatal cusp, the oblique ridge
  U6: {
    outline: [[-0.5, 0.34], [-0.3, 0.48], [0.05, 0.5], [0.34, 0.46], [0.5, 0.28], [0.5, -0.02], [0.42, -0.3], [0.24, -0.46], [-0.06, -0.5], [-0.34, -0.44], [-0.48, -0.22], [-0.5, 0.06]],
    cusps: [[-0.22, 0.24, 0.24], [0.24, 0.22, 0.21], [-0.16, -0.2, 0.29], [0.26, -0.24, 0.18], [-0.3, -0.42, 0.07]],
    grooves: [[[-0.4, 0.08], [-0.2, 0.05], [-0.02, 0.02]], [[-0.02, 0.02], [0, 0.26], [0.02, 0.48]], [[0.3, -0.04], [0.24, -0.22], [0.12, -0.36], [0.1, -0.48]], [[0.3, -0.04], [0.44, -0.02]]],
    pits: [[-0.36, 0.07], [-0.02, 0.02], [0.3, -0.04]],
    ridges: [[[-0.16, -0.2], [0.04, -0.02], [0.24, 0.2]]],
    table: [0.72, 0.66],
  },
  U7: {
    outline: [[-0.5, 0.32], [-0.26, 0.48], [0.1, 0.5], [0.38, 0.4], [0.5, 0.16], [0.42, -0.14], [0.24, -0.4], [-0.04, -0.5], [-0.32, -0.42], [-0.48, -0.18], [-0.5, 0.08]],
    cusps: [[-0.2, 0.24, 0.24], [0.24, 0.18, 0.18], [-0.12, -0.2, 0.3], [0.22, -0.22, 0.13]],
    grooves: [[[-0.4, 0.08], [-0.18, 0.04], [0.02, 0.02]], [[0.02, 0.02], [0.03, 0.24], [0.06, 0.48]], [[0.26, -0.04], [0.18, -0.26], [0.1, -0.46]]],
    pits: [[-0.36, 0.07], [0.02, 0.02], [0.26, -0.04]],
    ridges: [[[-0.12, -0.2], [0.06, -0.02], [0.24, 0.16]]],
    table: [0.72, 0.66],
  },
  U8: {
    outline: [[-0.5, 0.28], [-0.2, 0.48], [0.18, 0.46], [0.44, 0.24], [0.48, -0.06], [0.3, -0.38], [-0.02, -0.5], [-0.34, -0.4], [-0.5, -0.08]],
    cusps: [[-0.16, 0.22, 0.24], [0.2, 0.16, 0.17], [-0.02, -0.22, 0.28]],
    grooves: [[[-0.36, 0.04], [0, 0], [0.3, -0.06]], [[0, 0], [0.02, 0.24], [0.02, 0.46]]],
    pits: [[0, 0]],
    ridges: [],
    table: [0.7, 0.64],
  },
  // lower first molar: three buccal and two lingual cusps
  L6: {
    outline: [[-0.5, 0.26], [-0.36, 0.44], [-0.08, 0.5], [0.22, 0.48], [0.42, 0.34], [0.5, 0.08], [0.46, -0.24], [0.3, -0.44], [0, -0.5], [-0.3, -0.46], [-0.46, -0.28], [-0.5, -0.02]],
    cusps: [[-0.28, 0.24, 0.21], [0.02, 0.26, 0.2], [0.32, 0.16, 0.14], [-0.24, -0.24, 0.23], [0.18, -0.24, 0.21]],
    grooves: [[[-0.4, 0], [-0.1, 0.02], [0.16, 0.02], [0.4, -0.02]], [[-0.12, 0.02], [-0.14, 0.26], [-0.14, 0.48]], [[0.18, 0.04], [0.2, 0.24], [0.24, 0.44]], [[-0.02, 0.02], [-0.02, -0.26], [-0.02, -0.48]]],
    pits: [[-0.38, 0], [-0.02, 0.02], [0.38, -0.02]],
    ridges: [],
    table: [0.72, 0.64],
  },
  // lower second molar: four cusps and a cross-shaped groove
  L7: {
    outline: [[-0.5, 0.3], [-0.3, 0.48], [0, 0.5], [0.3, 0.48], [0.5, 0.3], [0.5, -0.3], [0.3, -0.48], [0, -0.5], [-0.3, -0.48], [-0.5, -0.3]],
    cusps: [[-0.22, 0.22, 0.23], [0.22, 0.22, 0.22], [-0.22, -0.22, 0.23], [0.22, -0.22, 0.22]],
    grooves: [[[-0.42, 0], [0, 0], [0.42, 0]], [[0, 0], [0, 0.47]], [[0, 0], [0, -0.47]]],
    pits: [[-0.38, 0], [0, 0], [0.38, 0]],
    ridges: [],
    table: [0.72, 0.66],
  },
  L8: {
    outline: [[-0.5, 0.28], [-0.28, 0.48], [0.04, 0.5], [0.32, 0.42], [0.5, 0.14], [0.46, -0.2], [0.24, -0.44], [-0.06, -0.5], [-0.34, -0.42], [-0.5, -0.14]],
    cusps: [[-0.22, 0.22, 0.22], [0.18, 0.2, 0.2], [-0.2, -0.22, 0.22], [0.18, -0.22, 0.2]],
    grooves: [[[-0.4, 0.02], [-0.04, 0], [0.36, -0.04]], [[-0.04, 0], [0, 0.24], [0, 0.46]], [[-0.04, 0], [-0.03, -0.24], [-0.02, -0.46]]],
    pits: [[-0.04, 0]],
    ridges: [],
    table: [0.7, 0.64],
  },
  // first primary molars, which have shapes of their own
  pU4: {
    outline: [[-0.5, 0.2], [-0.36, 0.46], [0.02, 0.5], [0.34, 0.44], [0.5, 0.2], [0.46, -0.12], [0.26, -0.42], [-0.06, -0.5], [-0.36, -0.4], [-0.5, -0.1]],
    cusps: [[-0.18, 0.22, 0.24], [0.24, 0.2, 0.18], [-0.02, -0.24, 0.26]],
    grooves: [[[-0.34, 0.04], [0, 0], [0.34, 0]], [[0, 0], [0.04, 0.24], [0.06, 0.46]]],
    pits: [[-0.3, 0.04], [0.3, 0]],
    ridges: [],
    table: [0.7, 0.64],
  },
  pL4: {
    outline: [[-0.5, 0.14], [-0.38, 0.46], [-0.06, 0.5], [0.26, 0.44], [0.46, 0.26], [0.5, -0.04], [0.38, -0.36], [0.06, -0.5], [-0.3, -0.44], [-0.48, -0.18]],
    cusps: [[-0.24, 0.22, 0.24], [0.2, 0.22, 0.18], [-0.2, -0.24, 0.2], [0.22, -0.22, 0.15]],
    grooves: [[[-0.36, 0], [0, 0], [0.36, -0.02]], [[0, 0], [0.01, 0.24], [0.02, 0.46]], [[0, 0], [0, -0.24], [0, -0.46]]],
    pits: [[-0.32, 0], [0.32, -0.02]],
    ridges: [],
    table: [0.7, 0.64],
  },
};

/** Which drawing a tooth uses. Primary teeth borrow the permanent shapes they resemble. */
function kindOf(t: Tooth): string {
  const upper = t.arch === "upper";
  if (t.dentition === "primary") {
    if (t.pos <= 2) return upper ? `U${t.pos}` : "L1";
    if (t.pos === 3) return upper ? "U3" : "L3";
    if (t.pos === 4) return upper ? "pU4" : "pL4";
    return upper ? "U6" : "L6";
  }
  if (!upper && t.pos <= 2) return "L1";
  return `${upper ? "U" : "L"}${t.pos}`;
}

export const occlusalAnatomy = (t: Tooth): OcclusalAnatomy => A[kindOf(t)];

/* ------------------------------------------------------------------ */
/* Seen from the front                                                 */
/* ------------------------------------------------------------------ */

export interface FrontalCrown {
  /** from the mesial neck round the biting edge to the distal neck */
  points: P[];
  /** width at the neck, as a share of the crown's widest width */
  neck: number;
  /** how far the neck line curves towards the root in the middle, as a share of the crown's height */
  dip: number;
  /** the tips of the cusps, where the pulp reaches up */
  horns: number[];
}

const F: Record<string, FrontalCrown> = {
  // upper central incisor: square mesial corner, rounded distal corner
  UI1: { points: [[0.34, 0], [0.46, 0.3], [0.5, 0.62], [0.49, 0.9], [0.44, 1, 1], [0.1, 1.02], [-0.25, 1], [-0.44, 0.92], [-0.5, 0.7], [-0.47, 0.36], [-0.34, 0]], neck: 0.68, dip: 0.12, horns: [0.18, -0.18] },
  UI2: { points: [[0.33, 0], [0.45, 0.3], [0.5, 0.6], [0.48, 0.86], [0.36, 0.98], [0.05, 1], [-0.28, 0.96], [-0.46, 0.82], [-0.5, 0.58], [-0.45, 0.3], [-0.33, 0]], neck: 0.66, dip: 0.12, horns: [0.14, -0.14] },
  LI: { points: [[0.33, 0], [0.42, 0.32], [0.48, 0.7], [0.5, 0.98, 1], [0, 1.01], [-0.5, 0.98, 1], [-0.48, 0.7], [-0.42, 0.32], [-0.33, 0]], neck: 0.66, dip: 0.1, horns: [0] },
  // canine: one pointed cusp, the mesial ridge shorter than the distal
  C: { points: [[0.33, 0], [0.46, 0.3], [0.5, 0.6], [0.42, 0.76], [0.2, 0.9], [0.06, 1, 1], [-0.16, 0.9], [-0.42, 0.72], [-0.5, 0.5], [-0.46, 0.26], [-0.33, 0]], neck: 0.66, dip: 0.12, horns: [0.06] },
  P: { points: [[0.35, 0], [0.47, 0.3], [0.5, 0.58], [0.4, 0.78], [0.18, 0.92], [0.02, 1, 1], [-0.18, 0.92], [-0.4, 0.76], [-0.5, 0.55], [-0.47, 0.28], [-0.35, 0]], neck: 0.7, dip: 0.08, horns: [0.02] },
  // molars seen from the cheek: two buccal cusps with the buccal groove between them
  M2: { points: [[0.4, 0], [0.48, 0.3], [0.5, 0.62], [0.42, 0.84], [0.24, 0.98], [0.1, 0.95], [0, 0.89, 1], [-0.1, 0.94], [-0.26, 0.96], [-0.42, 0.84], [-0.5, 0.6], [-0.48, 0.3], [-0.4, 0]], neck: 0.8, dip: 0.05, horns: [0.24, -0.26] },
  // lower first molar: three buccal cusps
  M3: { points: [[0.41, 0], [0.48, 0.32], [0.5, 0.64], [0.44, 0.86], [0.3, 0.99], [0.17, 0.95], [0.1, 0.9, 1], [0, 0.95], [-0.12, 0.96], [-0.2, 0.93], [-0.26, 0.89, 1], [-0.34, 0.93], [-0.44, 0.84], [-0.5, 0.62], [-0.48, 0.3], [-0.41, 0]], neck: 0.82, dip: 0.05, horns: [0.3, -0.06, -0.36] },
};

export function frontalCrown(t: Tooth): FrontalCrown {
  const upper = t.arch === "upper";
  let crown: FrontalCrown;
  if (t.group === "incisor") crown = upper ? (t.pos === 1 ? F.UI1 : F.UI2) : F.LI;
  else if (t.group === "canine") crown = F.C;
  else if (t.group === "premolar") crown = F.P;
  else if (!upper && t.pos === (t.dentition === "primary" ? 5 : 6)) crown = F.M3;
  else crown = F.M2;
  // primary teeth narrow more at the neck and bulge just above it
  return t.dentition === "primary" ? { ...crown, neck: crown.neck * 0.88 } : crown;
}
