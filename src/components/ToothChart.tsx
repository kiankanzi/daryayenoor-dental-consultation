"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { layoutFrontal, layoutOcclusal, occlusalFissures, occlusalOutline, occlusalSurfaces, type FrontalItem, type OcclusalItem } from "@/lib/chart-geometry";
import { AREA_LABEL, GROUP_LABEL, SURFACES, fullName, isArea, mixedTeeth, surfaceLabel, teethOf, whereText, type ChartDentition, type Surface, type Tooth } from "@/lib/teeth";
import { CATEGORY_LABEL, LAYERS, LAYER_BY_ID, STATE_BY_ID, TOOTH_STATES, markEntries, type Layer, type StateCategory, type ToothMark } from "@/lib/tooth-states";
import { formatJalali, toFa } from "@/lib/format";

const INK = "#3F3A56";
const SOFT = "#B4B0C6";
const PLUM = "#6B4FBB";

/* ---------- what the records of one tooth mean for how it is drawn ---------- */

function analyse(marks: ToothMark[]) {
  const has = (id: string) => marks.some((m) => m.state === id);
  const scope = (s: string) => marks.filter((m) => STATE_BY_ID[m.state]?.scope === s);
  const order: Layer[] = ["proposed", "reported", "completed", "existing"];
  // a tooth that was pointed at gets a ring; a tooth that is only part of a named area gets a soft wash
  const ring = order.slice(0, 3).find((l) => marks.some((m) => m.layer === l && !m.area));
  const wide = order.map((l) => marks.find((m) => m.layer === l && m.area)).find(Boolean);
  return {
    // a proposed extraction does not make the tooth absent yet
    absent: marks.some((m) => (m.state === "missing" && solid(m)) || m.state === "congenitally_missing"),
    hidden: has("unerupted") || has("impacted"),
    impacted: has("impacted"),
    partial: has("partially_erupted"),
    remnant: has("root_remnant"),
    implant: marks.find((m) => m.state === "implant"),
    pontic: marks.find((m) => m.state === "bridge_pontic"),
    // a record that names no surface covers the whole crown
    crown: [...scope("crown"), ...scope("surface").filter((m) => !m.surfaces?.length)],
    surface: scope("surface").filter((m) => m.surfaces?.length),
    rootCanal: marks.find((m) => m.state === "root_canal"),
    post: marks.find((m) => m.state === "post_core"),
    lesion: marks.find((m) => m.state === "periapical_lesion"),
    ortho: marks.find((m) => m.state === "orthodontic"),
    badges: marks.filter((m) => ["supernumerary", "mobility", "recession", "denture", "finding"].includes(m.state)),
    overlay: ring,
    wash: wide && !ring ? (wide.layer === "existing" ? STATE_BY_ID[wide.state].color : LAYER_BY_ID[wide.layer].color) : undefined,
  };
}

/** Confirmed and completed records are drawn solid; reported and proposed ones are drawn light and dashed. */
const solid = (m: ToothMark) => m.layer === "existing" || m.layer === "completed";
const paint = (m: ToothMark) => ({
  fill: STATE_BY_ID[m.state].color,
  fillOpacity: solid(m) ? 0.88 : 0.34,
  stroke: STATE_BY_ID[m.state].color,
  strokeWidth: solid(m) ? 0 : 1,
  strokeDasharray: solid(m) ? undefined : "2.5 2",
});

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

/* ---------- occlusal view ---------- */

function OcclusalTooth({ item, marks, selected, onSelect, tabbable, uid, still }: ToothProps & { item: OcclusalItem }) {
  const { tooth: t, w, d } = item;
  const a = analyse(marks);
  const outline = occlusalOutline(t, w, d);
  const clip = `${uid}-o-${t.fdi}`;
  const surfaces = occlusalSurfaces(t, w, d);
  const ghost = a.absent || a.remnant;
  return (
    <g {...interactive(t, selected, onSelect, marks.length, tabbable, still)}>
      <g transform={`matrix(${item.ux} ${item.uy} ${item.vx} ${item.vy} ${item.cx} ${item.cy})`}>
        <path d={occlusalOutline(t, w, d, 1.22, 1.22)} fill="transparent" />
        {a.wash && <path className="tooth-wash" d={occlusalOutline(t, w, d, 1.3, 1.3)} fill={a.wash} fillOpacity={0.2} />}
        {a.overlay && (
          <path key={a.overlay} className="mark" d={occlusalOutline(t, w, d, 1.2, 1.2)} fill="none" stroke={LAYER_BY_ID[a.overlay].color} strokeWidth={1.6} strokeDasharray={a.overlay === "completed" ? undefined : "3 2.5"} />
        )}
        <path
          className="tooth-body"
          d={outline}
          fill={ghost ? "transparent" : "#fff"}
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
            <g clipPath={`url(#${clip})`}>
              {a.crown.map((m) => (
                <path key={m.id} className="mark" d={outline} {...paint(m)} strokeWidth={0} />
              ))}
              {a.surface.flatMap((m) => m.surfaces!.map((s) => <path key={m.id + s} className="mark" d={surfaces[s]} {...paint(m)} />))}
            </g>
            <path d={occlusalFissures(t, w, d)} fill="none" stroke={a.hidden ? SOFT : "#A6A2B8"} strokeWidth={0.8} strokeLinecap="round" strokeLinejoin="round" />
            <path d={outline} fill="none" stroke={selected ? PLUM : INK} strokeWidth={selected ? 2 : 1.1} strokeDasharray={a.hidden ? "1.5 2.5" : undefined} opacity={a.hidden ? 0.7 : 1} />
          </>
        )}
        {a.absent && !a.implant && !a.pontic && <path d={`M${-w * 0.2} ${-d * 0.2}L${w * 0.2} ${d * 0.2}M${-w * 0.2} ${d * 0.2}L${w * 0.2} ${-d * 0.2}`} stroke={SOFT} strokeWidth={1.2} strokeLinecap="round" />}
        {a.remnant && <circle r={Math.min(w, d) * 0.2} fill="#8C6A4E" />}
        {a.pontic && <path d={outline} {...paint(a.pontic)} />}
        {a.implant && (
          <>
            <circle r={Math.min(w, d) * 0.3} fill="#fff" stroke={STATE_BY_ID.implant.color} strokeWidth={1.4} strokeDasharray={solid(a.implant) ? undefined : "2.5 2"} />
            <circle r={Math.min(w, d) * 0.1} fill={STATE_BY_ID.implant.color} />
          </>
        )}
        {a.rootCanal && !a.absent && <circle r={1.9} fill={STATE_BY_ID.root_canal.color} />}
        {a.ortho && <rect x={-w * 0.16} y={d * 0.5 - 1} width={w * 0.32} height={3.4} rx={1} fill={STATE_BY_ID.orthodontic.color} />}
      </g>
      <text x={item.labelX} y={item.labelY} className="tooth-number" textAnchor="middle" dominantBaseline="central">
        {toFa(t.fdi)}
      </text>
      {a.badges.map((m, i) => (
        <circle key={m.id} cx={item.labelX + (i - (a.badges.length - 1) / 2) * 6} cy={item.labelY + (t.arch === "upper" ? -9 : 9)} r={2.4} fill={STATE_BY_ID[m.state].color} />
      ))}
    </g>
  );
}

/* ---------- frontal view ---------- */

function FrontalTooth({ item, marks, selected, onSelect, tabbable, uid, labelY, still }: ToothProps & { item: FrontalItem; labelY: number }) {
  const { tooth: t, shape: s } = item;
  const a = analyse(marks);
  const clip = `${uid}-f-${t.fdi}`;
  const ghost = a.absent;
  const stroke = selected ? PLUM : ghost ? SOFT : INK;
  const sw = selected ? 2 : 1.1;
  const dash = ghost ? "3 2.5" : a.hidden ? "1.5 2.5" : undefined;
  // towards the midline: teeth on the screen's left have their mesial side on the right
  const mesial = t.side === "right" ? 1 : -1;
  const band = (m: ToothMark, surf: Surface) => {
    const p = paint(m);
    const k = m.id + surf;
    if (surf === "occlusal") return <rect key={k} x={-s.w} y={s.h * 0.7} width={s.w * 2} height={s.h} {...p} />;
    if (surf === "buccal") return <ellipse key={k} cx={0} cy={s.h * 0.42} rx={s.w * 0.2} ry={s.h * 0.17} {...p} />;
    if (surf === "lingual") return <ellipse key={k} cx={0} cy={s.h * 0.42} rx={s.w * 0.2} ry={s.h * 0.17} fill="none" stroke={p.fill} strokeWidth={1.3} strokeDasharray="2 1.6" />;
    const dirX = surf === "mesial" ? mesial : -mesial;
    return <rect key={k} x={dirX > 0 ? s.w * 0.2 : -s.w} y={-s.h} width={s.w * 0.8} height={s.h * 3} {...p} />;
  };
  const implantLen = s.rootLen * 0.82;
  const iw = s.neck * 0.3;
  const extra = [a.impacted ? "rotate(24)" : "", a.partial ? `translate(0 ${-s.h * 0.35})` : ""].join(" ");
  return (
    <g {...interactive(t, selected, onSelect, marks.length, tabbable, still)}>
      <g transform={`translate(${item.x} ${item.y}) scale(1 ${item.dir}) ${extra}`}>
        <rect x={-s.w / 2} y={-s.rootLen} width={s.w} height={s.rootLen + s.h} fill="transparent" />
        {a.wash && <rect className="tooth-wash" x={-s.w / 2 - 2.5} y={-s.rootLen - 3} width={s.w + 5} height={s.rootLen + s.h + 6} rx={5} fill={a.wash} fillOpacity={0.16} />}
        {a.overlay && (
          <rect
            x={-s.w / 2 - 1}
            y={-s.rootLen - 3}
            width={s.w + 2}
            height={s.rootLen + s.h + 6}
            rx={5}
            fill={LAYER_BY_ID[a.overlay].color}
            fillOpacity={0.07}
            stroke={LAYER_BY_ID[a.overlay].color}
            strokeWidth={1.2}
            strokeDasharray={a.overlay === "completed" ? undefined : "3 2.5"}
          />
        )}
        {/* roots */}
        {!(a.implant && ghost) && !a.pontic && (
          <g opacity={a.hidden ? 0.7 : 1}>
            {s.backRoot && <path d={s.backRoot} fill={ghost ? "none" : "#EEEAF9"} stroke={ghost ? SOFT : "#A6A2B8"} strokeWidth={0.9} strokeDasharray={dash} />}
            <path className="tooth-root" d={s.root} fill={ghost ? "none" : "#F7F5FC"} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" />
          </g>
        )}
        {a.implant && (
          <g stroke={STATE_BY_ID.implant.color} strokeWidth={1.2} strokeDasharray={solid(a.implant) ? undefined : "2.5 2"} strokeLinejoin="round">
            <path d={`M${-iw} 0L${-iw * 0.62} ${-implantLen}Q0 ${-implantLen - 3.5} ${iw * 0.62} ${-implantLen}L${iw} 0Z`} fill={STATE_BY_ID.implant.color} fillOpacity={solid(a.implant) ? 0.3 : 0.1} />
            {[0.2, 0.36, 0.52, 0.68, 0.84].map((f) => (
              <path key={f} d={`M${-iw * (1 - 0.38 * f) - 1.5} ${-implantLen * f}L${iw * (1 - 0.38 * f) + 1.5} ${-implantLen * f - 1.6}`} fill="none" strokeDasharray={undefined} strokeWidth={0.9} />
            ))}
          </g>
        )}
        {/* crown */}
        {!a.remnant && (
          <g opacity={a.hidden ? 0.7 : 1}>
            <path className="tooth-body" d={s.crown} fill={ghost ? "transparent" : "#fff"} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" />
            {a.pontic && <path d={s.crown} {...paint(a.pontic)} />}
            {!ghost && (a.crown.length > 0 || a.surface.length > 0) && (
              <>
                <clipPath id={clip}>
                  <path d={s.crown} />
                </clipPath>
                <g clipPath={`url(#${clip})`}>
                  {a.crown.map((m) => (
                    <path key={m.id} className="mark" d={s.crown} {...paint(m)} strokeWidth={0} />
                  ))}
                  {a.surface.flatMap((m) => m.surfaces!.map((surf) => band(m, surf)))}
                </g>
                <path d={s.crown} fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
              </>
            )}
          </g>
        )}
        {ghost && !a.implant && !a.pontic && <path d={`M${-s.w * 0.22} ${s.h * 0.28}L${s.w * 0.22} ${s.h * 0.72}M${-s.w * 0.22} ${s.h * 0.72}L${s.w * 0.22} ${s.h * 0.28}`} stroke={SOFT} strokeWidth={1.2} strokeLinecap="round" />}
        {/* inside the root */}
        {a.rootCanal && !ghost && s.apexes.map(([ax, ay], i) => <path key={i} d={`M0 ${s.h * 0.4}Q${ax * 0.5} ${ay * 0.3} ${ax} ${ay * 0.94}`} fill="none" stroke={STATE_BY_ID.root_canal.color} strokeWidth={1.7} strokeLinecap="round" opacity={solid(a.rootCanal!) ? 1 : 0.5} />)}
        {a.post && !ghost && <path d={`M0 ${s.h * 0.45}L0 ${-s.rootLen * 0.4}`} stroke={STATE_BY_ID.post_core.color} strokeWidth={3} strokeLinecap="round" />}
        {a.lesion && <circle cx={s.apexes[0][0]} cy={s.apexes[0][1] - 1} r={4.2} {...paint(a.lesion)} />}
        {a.ortho && <rect x={-s.w * 0.2} y={s.h * 0.4} width={s.w * 0.4} height={s.h * 0.22} rx={1.2} fill={STATE_BY_ID.orthodontic.color} />}
      </g>
      <text x={item.x} y={labelY} className="tooth-number" textAnchor="middle" dominantBaseline="central">
        {toFa(t.fdi)}
      </text>
      {a.badges.map((m, i) => (
        <circle key={m.id} cx={item.x + (i - (a.badges.length - 1) / 2) * 6} cy={labelY + (t.arch === "upper" ? 10 : -10)} r={2.4} fill={STATE_BY_ID[m.state].color} />
      ))}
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
            <span className="font-semibold text-ink">{info.name}</span> — {info.hint}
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
      <div ref={top} tabIndex={-1} className="flex items-start gap-4 rounded-2xl pl-10 outline-offset-4 lg:pl-0">
        <div className="pop grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-600 text-2xl font-bold text-white">{toFa(tooth.fdi)}</div>
        <div>
          <h3 className="text-lg font-bold leading-7 text-ink">{fullName(tooth)}</h3>
          <p className="text-sm text-muted">
            {GROUP_LABEL[tooth.group]}، {tooth.dentition === "primary" ? "شیری" : "دائمی"}، معمولاً {toFa(tooth.roots)} ریشه
          </p>
        </div>
      </div>
      <div className={wide ? "mt-5 lg:mt-0" : "mt-5"}>
        <SurfaceMap tooth={tooth} marks={marks} />
      </div>
      <div>
      <h4 className={`text-sm font-semibold text-ink ${wide ? "mt-4 lg:mt-0" : "mt-4"}`}>سوابق این دندان</h4>
      {marks.length === 0 ? (
        <p className="mt-1 text-sm leading-7 text-muted">هنوز چیزی ثبت نشده است.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {marks.map((m) => (
            <li key={m.id} className="rounded-xl border border-line bg-white px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATE_BY_ID[m.state].color }} />
                <span className="font-semibold text-ink">{STATE_BY_ID[m.state].label}</span>
                <span className="mr-auto shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs" style={{ color: LAYER_BY_ID[m.layer].color, background: LAYER_BY_ID[m.layer].color + "1A" }}>
                  {LAYER_BY_ID[m.layer].label}
                </span>
              </div>
              {m.area && isArea(m.area) && <p className="mt-1 text-muted">ثبت‌شده برای «{AREA_LABEL[m.area]}»</p>}
              {m.surfaces && <p className="mt-1 text-muted">سطوح: {m.surfaces.map((s) => surfaceLabel(tooth, s).name).join("، ")}</p>}
              {m.note && <p className="mt-1 text-ink">{m.note}</p>}
              <p className="mt-1 text-xs text-muted">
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
          <svg key={`o-${dentition}-${teeth.length}`} viewBox={`0 0 ${occlusal.width} ${occlusal.height}`} className="chart mx-auto block w-full max-w-[440px]" direction="ltr" role="group" aria-label="نمودار دندان‌ها، نمای بالا">
            <line x1={occlusal.width / 2} y1={22} x2={occlusal.width / 2} y2={occlusal.height - 22} stroke="#EBE8F1" strokeDasharray="2 4" />
            <text x={occlusal.width / 2} y={occlusal.upperLabelY} textAnchor="middle" className="chart-caption">فک بالا</text>
            <text x={occlusal.width / 2} y={occlusal.lowerLabelY} textAnchor="middle" className="chart-caption">فک پایین</text>
            <text x={6} y={occlusal.upperLabelY} textAnchor="start" className="chart-side">راست بیمار</text>
            <text x={occlusal.width - 6} y={occlusal.upperLabelY} textAnchor="end" className="chart-side">چپ بیمار</text>
            {occlusal.items.map((it) => (
              <OcclusalTooth key={it.tooth.fdi} item={it} marks={byTooth.get(it.tooth.fdi) ?? none} selected={isOn(it.tooth.fdi)} onSelect={(k) => pick(it.tooth.fdi, k)} tabbable={it.tooth.fdi === tabStop} uid={uid} still={still} />
            ))}
          </svg>
        ) : (
          <>
            <div ref={scroller} dir="ltr" className="overflow-x-auto pb-2">
              <svg key={`f-${dentition}-${teeth.length}`} viewBox={`0 0 ${frontal.width} ${frontal.height}`} className={`chart mx-auto block w-full ${dentition === "primary" ? "max-w-[560px]" : "min-w-[640px] max-w-[860px]"}`} direction="ltr" role="group" aria-label="نمودار دندان‌ها، نمای روبه‌رو">
                <line x1={frontal.width / 2} y1={26} x2={frontal.width / 2} y2={frontal.height - 26} stroke="#EBE8F1" strokeDasharray="2 4" />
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
              </svg>
            </div>
            {dentition !== "primary" && <p className="text-center text-xs text-faint lg:hidden">برای دیدن همهٔ دندان‌ها، نمودار را به چپ و راست بکشید.</p>}
          </>
        )}
        {dentition === "mixed" && !bare && <p className="mt-3 text-center text-xs leading-6 text-muted">در دورهٔ دندانی مخلوط، هر جایگاه دندانی را نشان می‌دهد که برای آن سابقه ثبت شده است؛ اگر سابقه‌ای نباشد، دندان معمول در سن بیمار نمایش داده می‌شود و دندانی که هنوز زمان رویش آن نرسیده، نمایش داده نمی‌شود. برای دیدن همهٔ دندان‌های یک مجموعه، «دائمی» یا «شیری» را انتخاب کنید.</p>}
      </div>

      {/* details: a side panel on wide screens, a sheet that slides up on phones */}
      {!bare && (
      <aside
        aria-label="جزئیات دندان"
        className={`fixed inset-x-0 bottom-[4.25rem] z-30 max-h-[46vh] overflow-y-auto rounded-t-3xl border border-line bg-white p-5 shadow-(--shadow-lift) transition-transform duration-300 ease-(--ease-out) lg:static lg:z-auto lg:max-h-none lg:translate-y-0 lg:rounded-3xl lg:bg-brand-50 lg:shadow-none lg:border-0 ${current ? "translate-y-0" : "translate-y-[calc(100%+5rem)]"}`}
      >
        {current ? (
          <>
            {/* stays in reach while the sheet is scrolled */}
            <div className="sticky top-0 z-10 flex h-0 justify-end lg:hidden">
              <button type="button" onClick={() => setSelected(null)} aria-label="بستن" className="-ml-1 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-muted shadow-sm">
                <X size={17} />
              </button>
            </div>
            <ToothDetail key={current.fdi} tooth={current} marks={currentMarks} wide={wide} focus={byKeyboard} />
          </>
        ) : (
          <div className={`hidden h-full flex-col items-center justify-center px-4 text-center lg:flex ${wide ? "py-6" : "min-h-64"}`}>
            <span className="relative grid h-12 w-12 place-items-center">
              <span className="pulse-ring absolute inset-0 rounded-full bg-brand-300" />
              <span className="relative h-4 w-4 rounded-full bg-brand-600" />
            </span>
            <p className="mt-4 font-semibold text-ink">یک دندان را انتخاب کنید</p>
            <p className="mt-1 text-sm leading-7 text-muted">نام، سطوح و سوابق آن اینجا نمایش داده می‌شود.</p>
          </div>
        )}
      </aside>
      )}
    </div>
  );
}

export function ChartLegend() {
  const categories: StateCategory[] = ["presence", "disease", "restoration"];
  return (
    <div className="fade">
      <h3 className="text-sm font-bold text-ink">لایه‌ها</h3>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
        {LAYERS.map((l) => (
          <li key={l.id} className="flex items-center gap-2" title={l.hint}>
            <span className="h-3.5 w-3.5 rounded-[5px] border-[1.5px]" style={{ borderColor: l.color, borderStyle: l.id === "existing" || l.id === "completed" ? "solid" : "dashed", background: l.id === "existing" ? l.color : "transparent" }} />
            {l.label}
          </li>
        ))}
      </ul>
      <div className="mt-5 grid gap-5 sm:grid-cols-3">
        {categories.map((c) => (
          <div key={c}>
            <h3 className="text-sm font-bold text-ink">{CATEGORY_LABEL[c]}</h3>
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
      <p className="mt-4 text-xs leading-6 text-muted">تشخیص پزشک و درمان انجام‌شده پررنگ، و مشکل به گفتهٔ بیمار و درمان پیشنهادی کم‌رنگ و خط‌چین نمایش داده می‌شوند. وقتی یک ناحیه ثبت شده باشد، دندان‌های آن ناحیه با هالهٔ کم‌رنگ مشخص می‌شوند. شماره‌گذاری دندان‌ها بر اساس استاندارد جهانی FDI است.</p>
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
    <ol className="fade relative space-y-4 border-r-2 border-brand-100 pr-5">
      {entries.map((e) => (
        <li key={`${e.source}-${e.layer}`} className={`relative text-sm ${e.until ? "opacity-60" : ""}`}>
          <span className="absolute -right-[1.7rem] top-1.5 h-3 w-3 rounded-full border-2 border-white" style={{ background: STATE_BY_ID[e.state]?.color ?? PLUM }} aria-hidden="true" />
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold text-ink">{STATE_BY_ID[e.state]?.label ?? e.state}</span>
            <span className="text-muted">{whereText(e.teeth, e.areas, toFa)}</span>
            <span className="rounded-full px-2 py-0.5 text-xs" style={{ color: LAYER_BY_ID[e.layer].color, background: LAYER_BY_ID[e.layer].color + "1A" }}>
              {LAYER_BY_ID[e.layer].label}
            </span>
            {e.until && (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-muted">
                {e.layer === "proposed" ? "انجام شد" : "دیگر برقرار نیست"}، {formatJalali(e.until)}
              </span>
            )}
          </p>
          {e.note && <p className="mt-0.5 leading-7 text-ink">{e.note}</p>}
          <p className="mt-0.5 text-xs text-muted">
            {formatJalali(e.date)}، {e.by}
          </p>
        </li>
      ))}
    </ol>
  );
}
