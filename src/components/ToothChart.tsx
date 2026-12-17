"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { frontalGum, layoutFrontal, layoutOcclusal, occlusalDetail, occlusalFissures, occlusalGum, occlusalOutline, occlusalSurfaces, type FrontalItem, type OcclusalItem } from "@/lib/chart-geometry";
import { AREA_LABEL, GROUP_LABEL, SURFACES, fullName, isArea, mixedTeeth, surfaceLabel, teethOf, type ChartDentition, type Surface, type Tooth } from "@/lib/teeth";
import { CATEGORY_LABEL, LAYERS, LAYER_BY_ID, STATE_BY_ID, TOOTH_STATES, markEntries, type Layer, type StateCategory, type ToothMark } from "@/lib/tooth-states";
import { formatJalali, toFa } from "@/lib/format";
import { ToothNo, Where } from "@/components/Teeth";
import { ToothIcon } from "@/components/ui";

const INK = "#3F3A56";
const SOFT = "#B4B0C6";
const PLUM = "#75598A";

/* ---------- what the records of one tooth mean for how it is drawn ---------- */

function analyse(all: ToothMark[]) {
  // planned treatment is drawn on top, as outlines only; everything else is the tooth as it is
  const planned = all.filter((m) => m.layer === "proposed");
  const marks = all.filter((m) => m.layer !== "proposed");
  const has = (id: string) => marks.some((m) => m.state === id);
  const scope = (list: ToothMark[], s: string) => list.filter((m) => STATE_BY_ID[m.state]?.scope === s);
  const order: Layer[] = ["proposed", "reported", "completed", "existing"];
  // what is about the gum is drawn on the gum itself, not as a ring or a wash over the tooth
  const onGum = (m: ToothMark) => STATE_BY_ID[m.state]?.scope === "gum";
  // a tooth that was pointed at gets a ring; a tooth that is only part of a named area gets a soft wash
  const ring = order.slice(0, 3).find((l) => all.some((m) => m.layer === l && !m.area && !onGum(m)));
  const wide = order.map((l) => all.find((m) => m.layer === l && m.area && !onGum(m))).find(Boolean);
  const gum = marks.filter((m) => onGum(m) && m.state !== "gum_treatment");
  const gumHas = (id: string) => gum.find((m) => m.state === id);
  return {
    absent: marks.some((m) => m.state === "missing" || m.state === "congenitally_missing"),
    hidden: has("unerupted") || has("impacted"),
    impacted: has("impacted"),
    partial: has("partially_erupted"),
    remnant: has("root_remnant"),
    implant: marks.find((m) => m.state === "implant"),
    pontic: marks.find((m) => m.state === "bridge_pontic"),
    // a record that names no surface covers the whole crown
    crown: [...scope(marks, "crown"), ...scope(marks, "surface").filter((m) => !m.surfaces?.length)],
    surface: scope(marks, "surface").filter((m) => m.surfaces?.length),
    rootCanal: marks.find((m) => m.state === "root_canal"),
    post: marks.find((m) => m.state === "post_core"),
    lesion: marks.find((m) => m.state === "periapical_lesion"),
    ortho: marks.find((m) => m.state === "orthodontic"),
    badges: all.filter((m) => ["supernumerary", "mobility", "denture", "finding"].includes(m.state)),
    gum: {
      // the gum is coloured by its most serious inflammation
      tint: GUM_TINT.map((id) => gumHas(id)).find(Boolean),
      bleeding: gumHas("gum_bleeding"),
      swelling: gumHas("gum_swelling"),
      abscess: gumHas("gum_abscess"),
      recession: gumHas("recession"),
      pocket: gumHas("periodontitis"),
      planned: planned.find((m) => m.state === "gum_treatment"),
    },
    plan: {
      crown: [...scope(planned, "crown"), ...scope(planned, "surface").filter((m) => !m.surfaces?.length)].filter((m) => m.state !== "bridge_pontic"),
      surface: scope(planned, "surface").filter((m) => m.surfaces?.length),
      root: scope(planned, "root"),
      extraction: planned.find((m) => m.state === "missing"),
      implant: planned.find((m) => m.state === "implant"),
      pontic: planned.find((m) => m.state === "bridge_pontic"),
      ortho: planned.find((m) => m.state === "orthodontic"),
    },
    overlay: ring,
    wash: wide && !ring ? (wide.layer === "existing" ? STATE_BY_ID[wide.state].color : LAYER_BY_ID[wide.layer].color) : undefined,
  };
}

/** Gum conditions that colour the gum, most serious first. */
const GUM_TINT = ["gum_abscess", "gum_swelling", "gum_bleeding", "gingivitis", "periodontitis"];
const gumLook = (m: ToothMark) => ({ fill: STATE_BY_ID[m.state].color, fillOpacity: solid(m) ? 0.45 : 0.28, stroke: solid(m) ? "none" : STATE_BY_ID[m.state].color, strokeWidth: 0.9, strokeDasharray: solid(m) ? undefined : "2.5 2" });
/** A drop of blood with its tip at (x, y), falling towards +y. */
const drop = (x: number, y: number, k = 1) => `M${x} ${y}C${x + 1.4 * k} ${y + 1.6 * k} ${x + 1.5 * k} ${y + 3 * k} ${x} ${y + 3.2 * k}C${x - 1.5 * k} ${y + 3 * k} ${x - 1.4 * k} ${y + 1.6 * k} ${x} ${y}Z`;

/** Found and done is drawn solid; what the patient reported is drawn light and dashed. */
const solid = (m: ToothMark) => m.layer === "existing" || m.layer === "completed";
const paint = (m: ToothMark) => ({
  fill: STATE_BY_ID[m.state].color,
  fillOpacity: solid(m) ? 0.88 : 0.34,
  stroke: STATE_BY_ID[m.state].color,
  strokeWidth: solid(m) ? 0 : 1,
  strokeDasharray: solid(m) ? undefined : "2.5 2",
});
/** Planned treatment: only its outline, dashed, in the treatment's colour. */
const outlined = (m: ToothMark, width = 1.5) => ({ fill: "none", stroke: STATE_BY_ID[m.state].color, strokeWidth: width, strokeDasharray: "3 2", strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

interface ToothProps {
  marks: ToothMark[];
  selected: boolean;
  /** `byKeyboard` moves the focus on to the details, where the keyboard user continues */
  onSelect: (byKeyboard?: boolean) => void;
  /** the one tooth the Tab key stops on; the arrow keys move between teeth from there */
  tabbable: boolean;
  uid: string;
  /** only drawn: cannot be chosen */
  still?: boolean;
}

function interactive(t: Tooth, selected: boolean, onSelect: (byKeyboard?: boolean) => void, count: number, tabbable: boolean, still?: boolean) {
  if (still) return { className: "tooth tooth-still", "data-selected": selected || undefined, style: { "--i": t.pos } as CSSProperties };
  return {
    role: "button" as const,
    tabIndex: tabbable ? 0 : -1,
    "aria-pressed": selected,
    "aria-label": `دندان ${toFa(t.fdi)}، ${fullName(t)}${count ? `، ${toFa(count)} مورد ثبت‌شده` : ""}`,
    onClick: () => onSelect(),
    onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(true);
      }
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const teeth = Array.from(e.currentTarget.ownerSVGElement?.querySelectorAll<SVGGElement>(".tooth") ?? []);
      teeth[(teeth.indexOf(e.currentTarget) + step + teeth.length) % teeth.length]?.focus();
    },
    onFocus: (e: React.FocusEvent<SVGGElement>) => {
      // the tooth that has the focus becomes the Tab stop, so leaving and coming back returns to it
      e.currentTarget.ownerSVGElement?.querySelectorAll(".tooth").forEach((el) => el.setAttribute("tabindex", el === e.currentTarget ? "0" : "-1"));
    },
    className: "tooth",
    "data-selected": selected || undefined,
    style: { "--i": t.pos } as CSSProperties,
  };
}

/** Shading shared by every tooth of one chart. */
function ChartDefs({ uid }: { uid: string }) {
  return (
    <defs>
      <radialGradient id={`${uid}-enamel`} cx="50%" cy="46%" r="62%">
        <stop offset="0" stopColor="#F7F5FB" />
        <stop offset="0.72" stopColor="#EDEAF4" />
        <stop offset="1" stopColor="#DDD7E9" />
      </radialGradient>
      <radialGradient id={`${uid}-cusp`}>
        <stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
        <stop offset="0.6" stopColor="#FFFFFF" stopOpacity="0.7" />
        <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${uid}-crown`} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#E4DFEE" />
        <stop offset="0.32" stopColor="#FFFFFF" />
        <stop offset="0.68" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E1DCEC" />
      </linearGradient>
      <linearGradient id={`${uid}-root`} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#E8DDC8" />
        <stop offset="0.5" stopColor="#FAF6EE" />
        <stop offset="1" stopColor="#E5D9C2" />
      </linearGradient>
    </defs>
  );
}

/* ---------- occlusal view ---------- */

function OcclusalTooth({ item, marks, selected, onSelect, tabbable, uid, still }: ToothProps & { item: OcclusalItem }) {
  const { tooth: t, w, d } = item;
  const a = analyse(marks);
  const outline = occlusalOutline(t, w, d);
  const clip = `${uid}-o-${t.fdi}`;
  const surfaces = occlusalSurfaces(t, w, d);
  const detail = occlusalDetail(t, w, d);
  const ghost = a.absent || a.remnant;
  const stroke = selected ? PLUM : INK;
  const inset = occlusalOutline(t, w, d, 0.8, 0.8);
  return (
    <g {...interactive(t, selected, onSelect, marks.length, tabbable, still)}>
      <g transform={`matrix(${item.ux} ${item.uy} ${item.vx} ${item.vy} ${item.cx} ${item.cy})`}>
        <path d={occlusalOutline(t, w, d, 1.22, 1.22)} fill="transparent" />
        {a.wash && <path className="tooth-wash" d={occlusalOutline(t, w, d, 1.3, 1.3)} fill={a.wash} fillOpacity={0.2} />}
        {a.overlay && (
          <path key={a.overlay} className="mark" d={occlusalOutline(t, w, d, 1.2, 1.2)} fill="none" stroke={LAYER_BY_ID[a.overlay].color} strokeWidth={1.6} strokeDasharray={a.overlay === "completed" ? undefined : "3 2.5"} />
        )}
        {/* the gum round the tooth */}
        {a.gum.tint && <path className="mark" d={`${occlusalOutline(t, w, d, a.gum.swelling ? 1.48 : 1.38, a.gum.swelling ? 1.48 : 1.38)}${occlusalOutline(t, w, d, 1.03, 1.03)}`} fillRule="evenodd" {...gumLook(a.gum.tint)} />}
        {a.gum.pocket && <path className="mark" d={occlusalOutline(t, w, d, 1.38, 1.38)} fill="none" stroke={STATE_BY_ID.periodontitis.color} strokeWidth={1.2} strokeDasharray="1.6 1.6" />}
        {a.gum.recession && <path className="mark" d={`M${-w * 0.34} ${d * 0.57}Q0 ${d * 0.72} ${w * 0.34} ${d * 0.57}`} fill="none" stroke={STATE_BY_ID.recession.color} strokeWidth={solid(a.gum.recession) ? 2.2 : 1.2} strokeDasharray={solid(a.gum.recession) ? undefined : "2.5 2"} strokeLinecap="round" />}
        {a.gum.planned && <path className="mark" d={occlusalOutline(t, w, d, 1.42, 1.42)} {...outlined(a.gum.planned, 1.3)} />}
        <path
          className="tooth-body"
          d={outline}
          fill={ghost ? "transparent" : `url(#${uid}-enamel)`}
          stroke={selected ? PLUM : ghost ? SOFT : INK}
          strokeWidth={selected ? 2 : 1.1}
          strokeDasharray={ghost ? "3 2.5" : a.hidden ? "1.5 2.5" : undefined}
          opacity={a.hidden ? 0.7 : a.partial ? 0.85 : 1}
        />
        {!ghost && (
          <>
            <clipPath id={clip}>
              <path d={outline} />
            </clipPath>
            <g clipPath={`url(#${clip})`} opacity={a.hidden ? 0.7 : 1}>
              {/* the relief of the crown: raised cusps catching the light */}
              {detail.cusps.map((c, i) => (
                <ellipse key={i} cx={c.cx} cy={c.cy} rx={c.rx} ry={c.ry} fill={`url(#${uid}-cusp)`} />
              ))}
              {a.crown.map((m) => (
                <path key={m.id} className="mark" d={outline} {...paint(m)} strokeWidth={0} />
              ))}
              {a.surface.flatMap((m) => m.surfaces!.map((s) => <path key={m.id + s} className="mark" d={surfaces[s]} {...paint(m)} />))}
              {a.plan.surface.flatMap((m) => m.surfaces!.map((s) => <path key={m.id + s} className="mark" d={surfaces[s]} {...outlined(m, 1.7)} />))}
            </g>
            {detail.table && <path d={detail.table} fill="none" stroke="#D3CDE0" strokeWidth={0.6} />}
            {detail.ridges && <path d={detail.ridges} fill="none" stroke="#C4BDD4" strokeWidth={0.8} strokeLinecap="round" strokeLinejoin="round" />}
            <path d={occlusalFissures(t, w, d)} fill="none" stroke={a.hidden ? SOFT : "#8E87A5"} strokeWidth={0.85} strokeLinecap="round" strokeLinejoin="round" />
            {detail.pits.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy} r={0.95} fill="#7D7694" />
            ))}
            <path d={outline} fill="none" stroke={stroke} strokeWidth={selected ? 2 : 1.1} strokeDasharray={a.hidden ? "1.5 2.5" : undefined} opacity={a.hidden ? 0.7 : 1} />
          </>
        )}
        {a.absent && !a.implant && !a.pontic && <path d={`M${-w * 0.2} ${-d * 0.2}L${w * 0.2} ${d * 0.2}M${-w * 0.2} ${d * 0.2}L${w * 0.2} ${-d * 0.2}`} stroke={SOFT} strokeWidth={1.2} strokeLinecap="round" />}
        {a.remnant && <circle r={Math.min(w, d) * 0.2} fill="#8C6A4E" />}
        {a.pontic && <path d={outline} {...paint(a.pontic)} />}
        {a.implant && (
          <>
            <circle r={Math.min(w, d) * 0.3} fill="#fff" stroke={STATE_BY_ID.implant.color} strokeWidth={1.4} />
            <circle r={Math.min(w, d) * 0.1} fill={STATE_BY_ID.implant.color} />
          </>
        )}
        {a.rootCanal && !a.absent && <circle r={1.9} fill={STATE_BY_ID.root_canal.color} />}
        {a.ortho && <rect x={-w * 0.16} y={d * 0.5 - 1} width={w * 0.32} height={3.4} rx={1} fill={STATE_BY_ID.orthodontic.color} />}
        {a.gum.bleeding && [-0.22, 0.22].map((x) => <path key={x} className="mark" d={drop(w * x, d * 0.55, 1.05)} fill={STATE_BY_ID.gum_bleeding.color} fillOpacity={solid(a.gum.bleeding!) ? 1 : 0.45} />)}
        {a.gum.abscess && <circle className="mark" cx={0} cy={d * 0.64} r={2.3} fill="#F4C84A" stroke={STATE_BY_ID.gum_abscess.color} strokeWidth={1.1} />}
        {/* planned treatment: outlines only */}
        {a.plan.crown.map((m) => (
          <path key={m.id} className="mark" d={inset} {...outlined(m, 1.8)} />
        ))}
        {a.plan.pontic && <path className="mark" d={inset} {...outlined(a.plan.pontic, 1.8)} />}
        {a.plan.root.map((m) => (
          <circle key={m.id} className="mark" r={2.6} {...outlined(m, 1.3)} />
        ))}
        {a.plan.implant && <circle className="mark" r={Math.min(w, d) * 0.3} {...outlined(a.plan.implant, 1.6)} />}
        {a.plan.extraction && <path className="mark" d={`M${-w * 0.26} ${-d * 0.26}L${w * 0.26} ${d * 0.26}M${-w * 0.26} ${d * 0.26}L${w * 0.26} ${-d * 0.26}`} {...outlined(a.plan.extraction, 1.8)} />}
        {a.plan.ortho && <rect className="mark" x={-w * 0.16} y={d * 0.5 - 1} width={w * 0.32} height={3.4} rx={1} {...outlined(a.plan.ortho, 1)} />}
      </g>
      <circle className="tooth-number-disc" cx={item.labelX} cy={item.labelY} r={10} />
      <text x={item.labelX} y={item.labelY} className="tooth-number" textAnchor="middle" dominantBaseline="central">
        {toFa(t.fdi)}
      </text>
      {a.badges.map((m, i) => (
        <circle key={m.id} cx={item.labelX + (i - (a.badges.length - 1) / 2) * 6} cy={item.labelY + (t.arch === "upper" ? -9 : 9)} r={2.4} fill={STATE_BY_ID[m.state].color} fillOpacity={m.layer === "proposed" ? 0 : 1} stroke={STATE_BY_ID[m.state].color} strokeWidth={m.layer === "proposed" ? 1 : 0} />
      ))}
    </g>
  );
}

/* ---------- frontal view ---------- */

/** +1 when the tooth's mesial side is on the right of the screen. */
const mesialSide = (t: Tooth) => (t.side === "right" ? 1 : -1);
const frontalTransform = (item: FrontalItem, a: ReturnType<typeof analyse>) =>
  `translate(${item.x} ${item.y}) scale(${mesialSide(item.tooth)} ${item.dir}) ${a.impacted ? "rotate(-24)" : ""} ${a.partial ? `translate(0 ${-item.shape.h * 0.35})` : ""}`;

/** The roots, drawn first so that the gum can lie over them and the crowns over the gum. */
function FrontalRoots({ item, marks, selected, uid }: { item: FrontalItem; marks: ToothMark[]; selected: boolean; uid: string }) {
  const s = item.shape;
  const a = analyse(marks);
  const ghost = a.absent;
  if ((a.implant && ghost) || a.pontic || (ghost && !a.remnant)) {
    return ghost && !a.implant && !a.pontic ? (
      <g transform={frontalTransform(item, a)} opacity={0.8}>
        <path d={s.root} fill="none" stroke={SOFT} strokeWidth={0.9} strokeDasharray="3 2.5" />
      </g>
    ) : null;
  }
  const stroke = selected ? PLUM : "#9B93AE";
  return (
    <g transform={frontalTransform(item, a)} opacity={a.hidden ? 0.7 : 1}>
      {s.backRoot && <path d={s.backRoot} fill="#EFE6D6" stroke="#B9AFC6" strokeWidth={0.8} />}
      <path className="tooth-root" d={s.root} fill={`url(#${uid}-root)`} stroke={stroke} strokeWidth={selected ? 1.8 : 1} strokeLinejoin="round" />
      {s.canals.map((c, i) => (
        <path key={i} d={c} fill="none" stroke="#E5C3CB" strokeWidth={1.1} strokeLinecap="round" />
      ))}
    </g>
  );
}

function FrontalTooth({ item, marks, selected, onSelect, tabbable, uid, labelY, still }: ToothProps & { item: FrontalItem; labelY: number }) {
  const { tooth: t, shape: s } = item;
  const a = analyse(marks);
  const clip = `${uid}-f-${t.fdi}`;
  const ghost = a.absent;
  const stroke = selected ? PLUM : ghost ? SOFT : INK;
  const sw = selected ? 2 : 1.1;
  const dash = ghost ? "3 2.5" : a.hidden ? "1.5 2.5" : undefined;
  // +x is mesial in the tooth's own frame
  const band = (surf: Surface, key: string, look: object) => {
    if (surf === "occlusal") return <rect key={key} x={-s.w} y={s.h * 0.72} width={s.w * 2} height={s.h} {...look} />;
    if (surf === "buccal") return <ellipse key={key} cx={0} cy={s.h * 0.44} rx={s.w * 0.22} ry={s.h * 0.18} {...look} />;
    if (surf === "lingual") return <ellipse key={key} cx={0} cy={s.h * 0.44} rx={s.w * 0.22} ry={s.h * 0.18} {...look} fill="none" strokeWidth={1.3} strokeDasharray="2 1.6" />;
    return <rect key={key} x={surf === "mesial" ? s.w * 0.22 : -s.w} y={-s.h} width={s.w * 0.78} height={s.h * 3} {...look} />;
  };
  const implantLen = s.rootLen * 0.82;
  const iw = s.neck * 0.3;
  const implant = (m: ToothMark, plannedOnly: boolean) => (
    <g stroke={STATE_BY_ID.implant.color} strokeWidth={1.2} strokeDasharray={plannedOnly ? "3 2" : undefined} strokeLinejoin="round">
      <path d={`M${-iw} 0L${-iw * 0.62} ${-implantLen}Q0 ${-implantLen - 3.5} ${iw * 0.62} ${-implantLen}L${iw} 0Z`} fill={plannedOnly ? "none" : STATE_BY_ID.implant.color} fillOpacity={0.3} />
      {!plannedOnly && [0.2, 0.36, 0.52, 0.68, 0.84].map((f) => <path key={f} d={`M${-iw * (1 - 0.38 * f) - 1.5} ${-implantLen * f}L${iw * (1 - 0.38 * f) + 1.5} ${-implantLen * f - 1.6}`} fill="none" strokeWidth={0.9} />)}
    </g>
  );
  const inset = `translate(0 ${s.h / 2}) scale(0.82) translate(0 ${-s.h / 2})`;
  // the gum at this tooth: from part way up the root down to the papillae either side of the crown
  const gumW = s.w + 1.4;
  const gumPap = s.h * 0.2;
  return (
    <g {...interactive(t, selected, onSelect, marks.length, tabbable, still)}>
      <g transform={frontalTransform(item, a)}>
        <rect x={-s.w / 2} y={-s.rootLen} width={s.w} height={s.rootLen + s.h} fill="transparent" />
        {a.wash && <rect className="tooth-wash" x={-s.w / 2 - 2.5} y={-s.rootLen - 3} width={s.w + 5} height={s.rootLen + s.h + 6} rx={5} fill={a.wash} fillOpacity={0.16} />}
        {a.overlay && (
          <rect x={-s.w / 2 - 1} y={-s.rootLen - 3} width={s.w + 2} height={s.rootLen + s.h + 6} rx={5} fill={LAYER_BY_ID[a.overlay].color} fillOpacity={0.06} stroke={LAYER_BY_ID[a.overlay].color} strokeWidth={1.2} strokeDasharray={a.overlay === "completed" ? undefined : "3 2.5"} />
        )}
        {a.implant && implant(a.implant, false)}
        {/* the gum at this tooth: its colour, a receded edge, a pocket, a planned treatment */}
        {a.gum.recession && !ghost && (
          <g className="mark">
            <path d={`M${-s.neck / 2} 0L${s.neck / 2} 0L${s.neck * 0.46} ${-s.rootLen * 0.24}L${-s.neck * 0.46} ${-s.rootLen * 0.24}Z`} fill={`url(#${uid}-root)`} stroke="#B9AFC6" strokeWidth={0.6} />
            <path d={`M${-gumW / 2} ${-s.rootLen * 0.2}Q0 ${-s.rootLen * 0.32} ${gumW / 2} ${-s.rootLen * 0.2}`} fill="none" stroke={STATE_BY_ID.recession.color} strokeWidth={solid(a.gum.recession) ? 1.8 : 1.1} strokeDasharray={solid(a.gum.recession) ? undefined : "2.5 2"} strokeLinecap="round" />
          </g>
        )}
        {a.gum.pocket && <path className="mark" d={`M${s.neck * 0.44} ${s.h * 0.02}L${s.neck * 0.4} ${-s.rootLen * 0.48}M${s.neck * 0.3} ${-s.rootLen * 0.48}L${s.neck * 0.5} ${-s.rootLen * 0.48}`} stroke={STATE_BY_ID.periodontitis.color} strokeWidth={1.6} strokeDasharray="2 1.5" strokeLinecap="round" />}
        {a.gum.planned && <path className="mark" d={`M${-gumW / 2} ${gumPap}Q0 ${-s.dip * 1.4} ${gumW / 2} ${gumPap}`} {...outlined(a.gum.planned, 1.6)} />}
        {/* crown */}
        {!a.remnant && (
          <g opacity={a.hidden ? 0.7 : 1}>
            <path className="tooth-body" d={s.crown} fill={ghost ? "transparent" : `url(#${uid}-crown)`} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" />
            {a.pontic && <path d={s.crown} {...paint(a.pontic)} />}
            {!ghost && (
              <>
                <clipPath id={clip}>
                  <path d={s.crown} />
                </clipPath>
                <g clipPath={`url(#${clip})`}>
                  <path d={s.pulp} fill="#F6E4E8" stroke="#EBCDD4" strokeWidth={0.6} opacity={0.6} />
                  {a.crown.map((m) => (
                    <path key={m.id} className="mark" d={s.crown} {...paint(m)} strokeWidth={0} />
                  ))}
                  {a.surface.flatMap((m) => m.surfaces!.map((surf) => band(surf, m.id + surf, paint(m))))}
                  {a.plan.surface.flatMap((m) => m.surfaces!.map((surf) => band(surf, m.id + surf, outlined(m, 1.7))))}
                </g>
                <path d={s.crown} fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
              </>
            )}
          </g>
        )}
        {ghost && !a.implant && !a.pontic && <path d={`M${-s.w * 0.22} ${s.h * 0.28}L${s.w * 0.22} ${s.h * 0.72}M${-s.w * 0.22} ${s.h * 0.72}L${s.w * 0.22} ${s.h * 0.28}`} stroke={SOFT} strokeWidth={1.2} strokeLinecap="round" />}
        {/* swollen gum spreads over the neck of the crown; blood shows at the gum line */}
        {a.gum.swelling && <path className="mark" d={`M${-gumW / 2} ${gumPap}Q0 ${s.h * 0.24} ${gumW / 2} ${gumPap}Q0 ${-s.dip * 1.4} ${-gumW / 2} ${gumPap}Z`} {...gumLook(a.gum.swelling)} fillOpacity={solid(a.gum.swelling) ? 0.6 : 0.25} />}
        {a.gum.bleeding && [[-gumW * 0.4, gumPap - 0.5], [gumW * 0.4, gumPap - 0.5], [0, s.h * 0.02]].map(([x, y]) => <path key={x} className="mark" d={drop(x, y, 1.15)} fill={STATE_BY_ID.gum_bleeding.color} fillOpacity={solid(a.gum.bleeding!) ? 1 : 0.45} />)}
        {a.gum.abscess && <circle className="mark" cx={s.apexes[0][0] * 0.5} cy={-s.rootLen * 0.3} r={2.8} fill="#F4C84A" stroke={STATE_BY_ID.gum_abscess.color} strokeWidth={1.2} />}
        {/* inside the root */}
        {a.rootCanal && !ghost && s.canals.map((c, i) => <path key={i} d={c} fill="none" stroke={STATE_BY_ID.root_canal.color} strokeWidth={1.9} strokeLinecap="round" />)}
        {a.post && !ghost && <path d={`M0 ${s.h * 0.45}L${s.apexes[0][0] * 0.3} ${-s.rootLen * 0.4}`} stroke={STATE_BY_ID.post_core.color} strokeWidth={3} strokeLinecap="round" />}
        {a.lesion && <circle cx={s.apexes[0][0]} cy={s.apexes[0][1] - 1} r={4.2} {...paint(a.lesion)} />}
        {a.ortho && <rect x={-s.w * 0.2} y={s.h * 0.4} width={s.w * 0.4} height={s.h * 0.22} rx={1.2} fill={STATE_BY_ID.orthodontic.color} />}
        {/* planned treatment: outlines only */}
        {a.plan.crown.map((m) => (
          <path key={m.id} className="mark" d={s.crown} transform={inset} {...outlined(m, 1.8)} />
        ))}
        {a.plan.pontic && <path className="mark" d={s.crown} transform={inset} {...outlined(a.plan.pontic, 1.8)} />}
        {!ghost && a.plan.root.map((m) => (m.state === "post_core" ? <path key={m.id} className="mark" d={`M0 ${s.h * 0.45}L${s.apexes[0][0] * 0.3} ${-s.rootLen * 0.4}`} {...outlined(m, 2)} /> : s.canals.map((c, i) => <path key={m.id + i} className="mark" d={c} {...outlined(m, 1.8)} />)))}
        {a.plan.implant && implant(a.plan.implant, true)}
        {a.plan.extraction && <path className="mark" d={`M${-s.w * 0.3} ${s.h * 0.15}L${s.w * 0.3} ${s.h * 0.85}M${-s.w * 0.3} ${s.h * 0.85}L${s.w * 0.3} ${s.h * 0.15}`} {...outlined(a.plan.extraction, 2)} />}
        {a.plan.ortho && <rect className="mark" x={-s.w * 0.2} y={s.h * 0.4} width={s.w * 0.4} height={s.h * 0.22} rx={1.2} {...outlined(a.plan.ortho, 1)} />}
      </g>
      <circle className="tooth-number-disc" cx={item.x} cy={labelY} r={10} />
      <text x={item.x} y={labelY} className="tooth-number" textAnchor="middle" dominantBaseline="central">
        {toFa(t.fdi)}
      </text>
      {a.badges.map((m, i) => (
        <circle key={m.id} cx={item.x + (i - (a.badges.length - 1) / 2) * 6} cy={labelY + (t.arch === "upper" ? 10 : -10)} r={2.4} fill={STATE_BY_ID[m.state].color} fillOpacity={m.layer === "proposed" ? 0 : 1} stroke={STATE_BY_ID[m.state].color} strokeWidth={m.layer === "proposed" ? 1 : 0} />
      ))}
    </g>
  );
}

/**
 * The colour of the gum at one tooth, seen from the front: the part of the arch's gum between this
 * tooth and its neighbours, cut to the gum's own shape.
 */
function FrontalGumColour({ item, marks, clip }: { item: FrontalItem; marks: ToothMark[]; clip: string }) {
  const a = analyse(marks);
  if (!a.gum.tint && !a.gum.planned) return null;
  const s = item.shape;
  const width = s.w + 1.4;
  const top = item.y - item.dir * s.rootLen * 0.7;
  const bottom = item.y + item.dir * s.h * 0.4;
  const box = { x: item.x - width / 2, y: Math.min(top, bottom), width, height: Math.abs(bottom - top) };
  return (
    <g clipPath={clip}>
      {a.gum.tint && <rect className="mark" {...box} {...gumLook(a.gum.tint)} stroke="none" />}
      {a.gum.planned && <rect className="mark" {...box} fill="#5FD3BF" fillOpacity={0.42} />}
    </g>
  );
}

/* ---------- bridges and braces: what joins one tooth to the next ---------- */

const JOINED = new Set(["bridge_abutment", "bridge_pontic", "orthodontic"]);

/**
 * Pairs of neighbouring teeth that one record joins: the units of a bridge, the teeth of a brace.
 * `order` lists the teeth of each arch from one end to the other.
 */
function joins(marks: ToothMark[], order: number[][]) {
  const bySource = new Map<string, { teeth: Set<number>; mark: ToothMark }>();
  for (const m of marks) {
    if (!JOINED.has(m.state)) continue;
    const key = `${m.source}|${m.layer}|${m.state === "orthodontic" ? "o" : "b"}`;
    const entry = bySource.get(key) ?? { teeth: new Set<number>(), mark: m };
    entry.teeth.add(m.fdi);
    bySource.set(key, entry);
  }
  const pairs: { a: number; b: number; mark: ToothMark }[] = [];
  for (const { teeth, mark } of bySource.values()) {
    for (const arch of order) {
      for (let i = 0; i + 1 < arch.length; i++) if (teeth.has(arch[i]) && teeth.has(arch[i + 1])) pairs.push({ a: arch[i], b: arch[i + 1], mark });
    }
  }
  return pairs;
}

function Joins({ pairs, at }: { pairs: ReturnType<typeof joins>; at: (fdi: number, wire: boolean) => [number, number] | null }) {
  return (
    <g className="mark" pointerEvents="none">
      {pairs.map(({ a, b, mark }) => {
        const wire = mark.state === "orthodontic";
        const p = at(a, wire);
        const q = at(b, wire);
        if (!p || !q) return null;
        const planned = mark.layer === "proposed";
        return <line key={`${mark.source}-${a}-${b}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={STATE_BY_ID[mark.state].color} strokeWidth={wire ? 1.1 : 3.2} strokeOpacity={planned ? 1 : 0.85} strokeDasharray={planned ? "3 2" : undefined} strokeLinecap="round" />;
      })}
    </g>
  );
}

/* ---------- details of the selected tooth ---------- */

function SurfaceMap({ tooth, marks }: { tooth: Tooth; marks: ToothMark[] }) {
  const [active, setActive] = useState<Surface | null>(null);
  const uid = useId();
  const k = 104 / Math.max(tooth.width, tooth.depth);
  const w = tooth.width * k;
  const d = tooth.depth * k;
  const outline = occlusalOutline(tooth, w, d);
  const shapes = occlusalSurfaces(tooth, w, d);
  const marked = (s: Surface) => marks.filter((m) => m.surfaces?.includes(s));
  const info = active ? surfaceLabel(tooth, active) : null;
  // the diagram is drawn cheek/lip side up and midline side on the left
  const around: [Surface, number, number][] = [
    ["buccal", 0, -d / 2 - 14],
    ["lingual", 0, d / 2 + 14],
    ["mesial", -w / 2 - 12, 0],
    ["distal", w / 2 + 12, 0],
  ];
  return (
    <div>
      <svg viewBox="-110 -86 220 172" className="mx-auto block w-full max-w-[260px]" direction="ltr" aria-label="سطوح دندان">
        <clipPath id={uid}>
          <path d={outline} />
        </clipPath>
        <g transform="scale(1 -1)">
          <g clipPath={`url(#${uid})`}>
            {SURFACES.map((s) => {
              const m = marked(s)[0];
              return (
                <path
                  key={s}
                  d={shapes[s]}
                  className="surface"
                  data-active={active === s || undefined}
                  fill={m ? STATE_BY_ID[m.state].color : "#fff"}
                  fillOpacity={m ? (solid(m) ? 0.88 : 0.34) : 1}
                  stroke="#D5D0E3"
                  strokeWidth={1}
                  role="button"
                  tabIndex={0}
                  aria-label={surfaceLabel(tooth, s).name}
                  onClick={() => setActive(s)}
                  onMouseEnter={() => setActive(s)}
                  onFocus={() => setActive(s)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setActive(s)}
                />
              );
            })}
          </g>
          <path d={outline} fill="none" stroke={INK} strokeWidth={1.4} />
        </g>
        {around.map(([s, x, y]) => (
          <text key={s} x={x} y={y} textAnchor={x < 0 ? "end" : x > 0 ? "start" : "middle"} dominantBaseline="central" className="surface-label" data-active={active === s || undefined}>
            {surfaceLabel(tooth, s).name}
          </text>
        ))}
      </svg>
      <p className="mt-1 min-h-10 text-center text-sm text-muted" aria-live="polite">
        {info ? (
          <>
            <span className="font-medium text-ink">{info.name}</span> — {info.hint}
            {active && marked(active).length > 0 && <>، {marked(active).map((m) => STATE_BY_ID[m.state].label).join("، ")}</>}
          </>
        ) : (
          "برای دیدن نام هر سطح، روی آن بزنید."
        )}
      </p>
    </div>
  );
}

function ToothDetail({ tooth, marks, wide, focus }: { tooth: Tooth; marks: ToothMark[]; wide: boolean; focus: boolean }) {
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) top.current?.focus();
  }, [focus]);
  return (
    <div className={`fade ${wide ? "lg:grid lg:grid-cols-[1fr_260px_1fr] lg:items-start lg:gap-8" : ""}`}>
      <div ref={top} tabIndex={-1} className="flex items-start gap-4 rounded-2xl pe-10 outline-offset-4 lg:pe-0">
        <ToothNo n={tooth.fdi} size="lg" />
        <div>
          <h3 className="text-lg font-semibold text-ink">{fullName(tooth)}</h3>
          <p className="text-sm text-muted">
            {GROUP_LABEL[tooth.group]}، {tooth.dentition === "primary" ? "شیری" : "دائمی"}، معمولاً {toFa(tooth.roots)} ریشه
          </p>
        </div>
      </div>
      <div className={wide ? "mt-5 lg:mt-0" : "mt-5"}>
        <SurfaceMap tooth={tooth} marks={marks} />
      </div>
      <div>
      <h4 className={`text-sm font-medium text-ink ${wide ? "mt-4 lg:mt-0" : "mt-4"}`}>سوابق این دندان</h4>
      {marks.length === 0 ? (
        <p className="mt-1 text-sm leading-7 text-muted">هنوز چیزی ثبت نشده است.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {marks.map((m) => (
            <li key={m.id} className="py-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATE_BY_ID[m.state].color }} />
                <span className="font-medium text-ink">{STATE_BY_ID[m.state].label}</span>
                <LayerTag layer={m.layer} className="ms-auto shrink-0" />
              </div>
              {m.area && isArea(m.area) && <p className="mt-1 text-muted">ثبت‌شده برای «{AREA_LABEL[m.area]}»</p>}
              {m.surfaces && <p className="mt-1 text-muted">سطوح: {m.surfaces.map((s) => surfaceLabel(tooth, s).name).join("، ")}</p>}
              {m.note && <p className="mt-1 text-ink">{m.note}</p>}
              <p className="mt-1 text-[0.8125rem] text-faint">
                {m.by}، {formatJalali(m.date)}
              </p>
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}

/* ---------- the chart ---------- */

export type ChartView = "occlusal" | "frontal";

export interface ToothChartProps {
  marks: ToothMark[];
  dentition: ChartDentition;
  /** the patient's age, which decides the teeth of a mixed dentition */
  age?: number | null;
  view: ChartView;
  /** turns the chart into a multi-select of teeth, without the details panel */
  picker?: { selected: number[]; onToggle: (fdi: number) => void };
  /** only shows the teeth: nothing can be chosen and there is no details panel */
  still?: boolean;
  /** teeth to draw as chosen on a still chart */
  lit?: number[];
}

/**
 * The tooth chart. It only shows: what is drawn on it comes from the forms of the account manager
 * and the doctor (see getToothMarks). Choosing a tooth opens its name, surfaces and records.
 */
export default function ToothChart({ marks, dentition, age, view, picker, still, lit }: ToothChartProps) {
  const uid = useId().replace(/:/g, "");
  const [selected, setSelected] = useState<number | null>(null);
  const [byKeyboard, setByKeyboard] = useState(false);
  // which teeth a mixed dentition shows depends on what is recorded, so it is worked out from the records
  // a tooth that is only part of a named area does not count: an area names both sets of teeth
  const recorded = marks.filter((m) => !m.area).map((m) => m.fdi).sort().join();
  const teeth = useMemo(() => (dentition === "mixed" ? mixedTeeth(age ?? 9, new Set(recorded.split(",").map(Number))) : teethOf(dentition)), [dentition, age, recorded]);
  const occlusal = useMemo(() => layoutOcclusal(dentition, teeth), [dentition, teeth]);
  const frontal = useMemo(() => layoutFrontal(dentition, teeth), [dentition, teeth]);
  const byTooth = useMemo(() => {
    const map = new Map<number, ToothMark[]>();
    for (const m of marks) map.set(m.fdi, [...(map.get(m.fdi) ?? []), m]);
    return map;
  }, [marks]);
  const scroller = useRef<HTMLDivElement>(null);
  // neighbouring teeth along each arch, for the bars of a bridge and the wire of a brace
  const occlusalJoins = useMemo(() => {
    const order = (["upper", "lower"] as const).map((arch) => {
      const inArch = occlusal.items.filter((i) => i.tooth.arch === arch);
      return [...inArch.filter((i) => i.tooth.side === "right").sort((a, b) => b.tooth.pos - a.tooth.pos), ...inArch.filter((i) => i.tooth.side === "left").sort((a, b) => a.tooth.pos - b.tooth.pos)].map((i) => i.tooth.fdi);
    });
    return joins(marks, order);
  }, [marks, occlusal]);
  const frontalJoins = useMemo(() => joins(marks, (["upper", "lower"] as const).map((arch) => frontal.items.filter((i) => i.tooth.arch === arch).sort((a, b) => a.x - b.x).map((i) => i.tooth.fdi))), [marks, frontal]);

  // a tooth that is not on the chart being shown cannot stay selected
  const current = (selected && teeth.find((t) => t.fdi === selected)) || null;

  // on narrow screens the frontal view scrolls sideways; start it centred on the front teeth
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [view, dentition]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = (fdi: number, keyboard = false) => {
    if (still) return;
    if (picker) return picker.onToggle(fdi);
    setByKeyboard(keyboard);
    setSelected((s) => (s === fdi ? null : fdi));
  };

  // On a wide screen the details sit beside the chart. If the page is scrolled so far down that
  // their top (the tooth's name) is cut off, bring it back into view when a tooth is chosen.
  const details = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = details.current;
    if (!el || selected === null || !window.matchMedia("(min-width: 1024px)").matches) return;
    if (el.getBoundingClientRect().top < 0) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    }
  }, [selected]);
  // the Tab key stops on one tooth only: the chosen one, or the first
  const tabStop = (picker ? picker.selected.find((f) => teeth.some((t) => t.fdi === f)) : current?.fdi) ?? occlusal.items[0]?.tooth.fdi;
  const isOn = (fdi: number) => (still ? !!lit?.includes(fdi) : picker ? picker.selected.includes(fdi) : current?.fdi === fdi);
  const bare = !!picker || !!still;
  const none: ToothMark[] = [];
  const currentMarks = current ? byTooth.get(current.fdi) ?? none : none;
  // the frontal view needs the full width, so its details sit underneath instead of beside it
  const wide = view === "frontal";

  return (
    <div className={bare ? "" : wide ? "lg:space-y-6" : "lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8"}>
      <div className="min-w-0">
        {view === "occlusal" ? (
          <svg key={`o-${dentition}-${teeth.length}`} viewBox={`0 0 ${occlusal.width} ${occlusal.height}`} className="chart mx-auto block w-full max-w-[500px]" direction="ltr" role="group" aria-label="نمودار دندان‌ها، نمای بالا">
            <ChartDefs uid={uid} />
            {(["upper", "lower"] as const).map((arch) => {
              const gum = occlusalGum(occlusal.items, arch);
              // the gum: a band of soft pink with a darker edge, so the arch reads at a glance
              return (
                <g key={arch} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d={gum.path} stroke="#E7A9B9" strokeWidth={gum.width + 2.4} />
                  <path d={gum.path} stroke="#F7D5DE" strokeWidth={gum.width} />
                </g>
              );
            })}
            <line x1={occlusal.width / 2} y1={22} x2={occlusal.width / 2} y2={occlusal.height - 22} stroke="#CFC8DA" strokeDasharray="2 4" />
            <text x={occlusal.width / 2} y={occlusal.upperLabelY} textAnchor="middle" className="chart-caption">فک بالا</text>
            <text x={occlusal.width / 2} y={occlusal.lowerLabelY} textAnchor="middle" className="chart-caption">فک پایین</text>
            <text x={6} y={occlusal.upperLabelY} textAnchor="start" className="chart-side">راست بیمار</text>
            <text x={occlusal.width - 6} y={occlusal.upperLabelY} textAnchor="end" className="chart-side">چپ بیمار</text>
            {occlusal.items.map((it) => (
              <OcclusalTooth key={it.tooth.fdi} item={it} marks={byTooth.get(it.tooth.fdi) ?? none} selected={isOn(it.tooth.fdi)} onSelect={(k) => pick(it.tooth.fdi, k)} tabbable={it.tooth.fdi === tabStop} uid={uid} still={still} />
            ))}
            <Joins
              pairs={occlusalJoins}
              at={(fdi, wire) => {
                const it = occlusal.items.find((i) => i.tooth.fdi === fdi);
                if (!it) return null;
                const out = wire ? it.d * 0.5 + 0.7 : 0;
                return [it.cx + it.vx * out, it.cy + it.vy * out];
              }}
            />
          </svg>
        ) : (
          <>
            <div ref={scroller} dir="ltr" className="overflow-x-auto pb-2">
              <svg key={`f-${dentition}-${teeth.length}`} viewBox={`0 0 ${frontal.width} ${frontal.height}`} className={`chart mx-auto block w-full ${dentition === "primary" ? "max-w-[560px]" : "min-w-[640px] max-w-[860px]"}`} direction="ltr" role="group" aria-label="نمودار دندان‌ها، نمای روبه‌رو">
                <ChartDefs uid={uid} />
                <line x1={frontal.width / 2} y1={26} x2={frontal.width / 2} y2={frontal.height - 26} stroke="#CFC8DA" strokeDasharray="2 4" />
                <g aria-hidden="true">
                  {frontal.items.map((it) => (
                    <FrontalRoots key={it.tooth.fdi} item={it} marks={byTooth.get(it.tooth.fdi) ?? none} selected={isOn(it.tooth.fdi)} uid={uid} />
                  ))}
                  {(["upper", "lower"] as const).map((arch) => (
                    <path key={arch} d={frontalGum(frontal, arch)} fill="#F2C4CF" fillOpacity={0.72} stroke="#DB8FA4" strokeOpacity={0.9} strokeWidth={1} pointerEvents="none" />
                  ))}
                  {(["upper", "lower"] as const).map((arch) => (
                    <clipPath key={arch} id={`${uid}-gum-${arch}`}>
                      <path d={frontalGum(frontal, arch)} />
                    </clipPath>
                  ))}
                  {frontal.items.map((it) => (
                    <FrontalGumColour key={it.tooth.fdi} item={it} marks={byTooth.get(it.tooth.fdi) ?? none} clip={`url(#${uid}-gum-${it.tooth.arch})`} />
                  ))}
                </g>
                <text x={4} y={frontal.planeY} textAnchor="start" dominantBaseline="central" className="chart-side">راست بیمار</text>
                <text x={frontal.width - 4} y={frontal.planeY} textAnchor="end" dominantBaseline="central" className="chart-side">چپ بیمار</text>
                {frontal.items.map((it) => (
                  <FrontalTooth
                    key={it.tooth.fdi}
                    item={it}
                    labelY={it.tooth.arch === "upper" ? frontal.upperLabelY : frontal.lowerLabelY}
                    marks={byTooth.get(it.tooth.fdi) ?? none}
                    selected={isOn(it.tooth.fdi)}
                    onSelect={(k) => pick(it.tooth.fdi, k)}
                    tabbable={it.tooth.fdi === tabStop}
                    uid={uid}
                    still={still}
                  />
                ))}
                <Joins
                  pairs={frontalJoins}
                  at={(fdi, wire) => {
                    const it = frontal.items.find((i) => i.tooth.fdi === fdi);
                    return it ? [it.x, it.y + it.dir * it.shape.h * (wire ? 0.51 : 0.55)] : null;
                  }}
                />
              </svg>
            </div>
            {dentition !== "primary" && <p className="text-center text-xs text-faint lg:hidden">برای دیدن همهٔ دندان‌ها، نمودار را به چپ و راست بکشید.</p>}
          </>
        )}
        {!bare && <ChartKey />}
        {dentition === "mixed" && !bare && <p className="mt-3 text-center text-[0.8125rem] leading-6 text-faint">در دورهٔ دندانی مخلوط، هر جایگاه دندانی را نشان می‌دهد که برای آن سابقه ثبت شده است؛ اگر سابقه‌ای نباشد، دندان معمول در سن بیمار نمایش داده می‌شود و دندانی که هنوز زمان رویش آن نرسیده، نمایش داده نمی‌شود. برای دیدن همهٔ دندان‌های یک مجموعه، «دائمی» یا «شیری» را انتخاب کنید.</p>}
      </div>

      {/* details: a side panel on wide screens that stays in view beside the chart, a sheet that slides up on phones */}
      {!bare && (
      <aside
        ref={details}
        aria-label="جزئیات دندان"
        className={`fixed inset-x-0 bottom-[4.25rem] z-30 max-h-[46vh] overflow-y-auto rounded-t-3xl border border-line bg-white p-5 shadow-(--shadow-lift) transition-transform duration-300 ease-(--ease-out) lg:sticky lg:top-6 lg:bottom-auto lg:scroll-mt-6 lg:z-auto lg:max-h-none lg:self-start lg:translate-y-0 lg:rounded-2xl lg:bg-white lg:shadow-none ${current ? "translate-y-0" : "translate-y-[calc(100%+5rem)]"}`}
      >
        {current ? (
          <>
            {/* stays in reach while the sheet is scrolled */}
            <div className="sticky top-0 z-10 flex h-0 justify-end lg:hidden">
              <button type="button" onClick={() => setSelected(null)} aria-label="بستن" className="-me-1 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised text-muted">
                <X size={17} />
              </button>
            </div>
            <ToothDetail key={current.fdi} tooth={current} marks={currentMarks} wide={wide} focus={byKeyboard} />
          </>
        ) : (
          <div className={`hidden h-full flex-col items-center justify-center px-4 text-center lg:flex ${wide ? "py-6" : "min-h-64"}`}>
            <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand-600">
              <ToothIcon size={28} />
            </span>
            <p className="mt-3 font-medium text-ink">یک دندان را انتخاب کنید</p>
            <p className="mt-1 text-sm leading-7 text-muted">نام، سطوح و سوابق آن اینجا نمایش داده می‌شود.</p>
          </div>
        )}
      </aside>
      )}
    </div>
  );
}

/** The swatch of a layer: solid for what was found or done, dashed for what was said or planned. */
function LayerSwatch({ layer, size = "sm" }: { layer: Layer; size?: "sm" | "md" }) {
  const l = LAYER_BY_ID[layer];
  const solidLayer = layer === "existing" || layer === "completed";
  return (
    <span
      className={`shrink-0 border-[1.5px] ${size === "md" ? "h-3.5 w-3.5 rounded-[5px]" : "h-2.5 w-2.5 rounded-[3px]"}`}
      style={{ borderColor: l.color, borderStyle: solidLayer ? "solid" : "dashed", background: solidLayer ? l.color : layer === "reported" ? `${l.color}40` : "transparent" }}
      aria-hidden="true"
    />
  );
}

/** A short key under the chart: how each kind of record is drawn. The full key is behind «راهنما». */
function ChartKey() {
  return (
    <ul className="mx-auto mt-4 flex max-w-[500px] flex-wrap justify-center gap-x-4 gap-y-1.5 text-[0.8125rem] text-muted" aria-label="راهنمای رنگ‌ها">
      {LAYERS.map((l) => (
        <li key={l.id} className="flex items-center gap-1.5" title={l.hint}>
          <LayerSwatch layer={l.id} />
          {l.label}
        </li>
      ))}
    </ul>
  );
}

/** Which layer a record is on, with the same swatch as the legend. */
function LayerTag({ layer, className = "" }: { layer: Layer; className?: string }) {
  const l = LAYER_BY_ID[layer];
  return (
    <span className={`tag ${className}`}>
      <LayerSwatch layer={layer} />
      {l.label}
    </span>
  );
}

export function ChartLegend() {
  const categories: StateCategory[] = ["presence", "disease", "gum", "restoration"];
  return (
    <div className="fade">
      <h3 className="text-sm font-medium text-ink">لایه‌ها</h3>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
        {LAYERS.map((l) => (
          <li key={l.id} className="flex items-center gap-2" title={l.hint}>
            <LayerSwatch layer={l.id} size="md" />
            {l.label}
          </li>
        ))}
      </ul>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((c) => (
          <div key={c}>
            <h3 className="text-sm font-medium text-ink">{CATEGORY_LABEL[c]}</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-muted">
              {TOOTH_STATES.filter((s) => s.category === c).map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-5 max-w-3xl text-[0.8125rem] leading-6 text-faint">نمودار وضعیت فعلی دهان را نشان می‌دهد: تشخیص پزشک و درمان انجام‌شده پررنگ، مشکل به گفتهٔ بیمار کم‌رنگ و خط‌چین، و درمان پیشنهادی فقط با خط‌چین دور، به رنگ همان درمان. درمانی که انجام شده، جای مشکلی را که درمان کرده می‌گیرد. وقتی یک ناحیه ثبت شده باشد، دندان‌های آن ناحیه با هالهٔ کم‌رنگ مشخص می‌شوند. وضعیت لثه روی خود لثه کشیده می‌شود: رنگ لثه برای التهاب، قطرهٔ خون برای خونریزی، نقطهٔ زرد برای آبسه، لبهٔ عقب‌رفته برای تحلیل و خط‌چین برای پاکت لثه. شماره‌گذاری دندان‌ها بر اساس استاندارد جهانی FDI است.</p>
    </div>
  );
}

/**
 * Every record on the chart in the order it was made, newest first: the mouth's history across all
 * cases. A record that came from one form entry is one line, however many teeth it covers; one that
 * no longer applies stays in the list with the day it ended.
 */
export function ChartHistory({ marks }: { marks: ToothMark[] }) {
  const entries = markEntries(marks).sort((a, b) => b.date.localeCompare(a.date));
  if (entries.length === 0) return <p className="fade text-sm text-muted">هنوز چیزی روی نمودار ثبت نشده است.</p>;
  return (
    <ol className="fade relative space-y-4 border-s-2 border-line ps-5">
      {entries.map((e) => (
        <li key={`${e.source}-${e.layer}`} className={`relative text-sm ${e.until ? "opacity-60" : ""}`}>
          <span className="absolute -start-[1.7rem] top-1.5 h-3 w-3 rounded-full border-2 border-white" style={{ background: STATE_BY_ID[e.state]?.color ?? PLUM }} aria-hidden="true" />
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-ink">{STATE_BY_ID[e.state]?.label ?? e.state}</span>
            <Where teeth={e.teeth} areas={e.areas} />
            <LayerTag layer={e.layer} />
            {e.until && (
              <span className="tag">
                {e.layer === "proposed" ? "انجام شد" : "دیگر برقرار نیست"}، {formatJalali(e.until)}
              </span>
            )}
          </p>
          {e.note && <p className="mt-0.5 leading-7 text-ink">{e.note}</p>}
          <p className="mt-0.5 text-[0.8125rem] text-faint">
            {formatJalali(e.date)}، {e.by}
          </p>
        </li>
      ))}
    </ol>
  );
}
