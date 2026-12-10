"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Trash2, X } from "lucide-react";
import type { MarkInput } from "@/lib/api";
import { layoutFrontal, layoutOcclusal, occlusalFissures, occlusalOutline, occlusalSurfaces, type FrontalItem, type OcclusalItem } from "@/lib/chart-geometry";
import { GROUP_LABEL, SURFACES, fullName, surfaceLabel, toothByFdi, type Dentition, type Surface, type Tooth } from "@/lib/teeth";
import { CATEGORY_LABEL, LAYERS, LAYER_BY_ID, STATE_BY_ID, TOOTH_STATES, type Layer, type StateCategory, type ToothMark } from "@/lib/tooth-states";
import { formatJalali, toFa } from "@/lib/format";

const INK = "#3F3A56";
const SOFT = "#B4B0C6";
const PLUM = "#6B4FBB";

/* ---------- what the records of one tooth mean for how it is drawn ---------- */

function analyse(marks: ToothMark[]) {
  const has = (id: string) => marks.some((m) => m.state === id);
  const scope = (s: string) => marks.filter((m) => STATE_BY_ID[m.state]?.scope === s);
  const overlay = (["referral", "proposed", "reported", "completed"] as Layer[]).find((l) => marks.some((m) => m.layer === l));
  return {
    // a proposed extraction does not make the tooth absent yet
    absent: marks.some((m) => (m.state === "missing" && solid(m)) || m.state === "congenitally_missing"),
    hidden: has("unerupted") || has("impacted"),
    impacted: has("impacted"),
    partial: has("partially_erupted"),
    remnant: has("root_remnant"),
    implant: marks.find((m) => m.state === "implant"),
    pontic: marks.find((m) => m.state === "bridge_pontic"),
    crown: scope("crown"),
    surface: scope("surface").filter((m) => m.surfaces?.length),
    rootCanal: marks.find((m) => m.state === "root_canal"),
    post: marks.find((m) => m.state === "post_core"),
    lesion: marks.find((m) => m.state === "periapical_lesion"),
    ortho: marks.find((m) => m.state === "orthodontic"),
    badges: marks.filter((m) => ["supernumerary", "mobility", "recession", "denture"].includes(m.state)),
    overlay,
  };
}

/** Confirmed and completed records are drawn solid; reported, proposed and referral ones are drawn light and dashed. */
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
  onSelect: () => void;
  uid: string;
}

function interactive(t: Tooth, selected: boolean, onSelect: () => void, count: number) {
  return {
    role: "button" as const,
    tabIndex: 0,
    "aria-pressed": selected,
    "aria-label": `دندان ${toFa(t.fdi)}، ${fullName(t)}${count ? `، ${toFa(count)} مورد ثبت‌شده` : ""}`,
    onClick: onSelect,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect();
      }
    },
    className: "tooth",
    "data-selected": selected || undefined,
    style: { "--i": t.pos } as CSSProperties,
  };
}

/* ---------- occlusal view ---------- */

function OcclusalTooth({ item, marks, selected, onSelect, uid }: ToothProps & { item: OcclusalItem }) {
  const { tooth: t, w, d } = item;
  const a = analyse(marks);
  const outline = occlusalOutline(t, w, d);
  const clip = `${uid}-o-${t.fdi}`;
  const surfaces = occlusalSurfaces(t, w, d);
  const ghost = a.absent || a.remnant;
  return (
    <g {...interactive(t, selected, onSelect, marks.length)}>
      <g transform={`matrix(${item.ux} ${item.uy} ${item.vx} ${item.vy} ${item.cx} ${item.cy})`}>
        <path d={occlusalOutline(t, w, d, 1.22, 1.22)} fill="transparent" />
        {a.overlay && (
          <path d={occlusalOutline(t, w, d, 1.2, 1.2)} fill="none" stroke={LAYER_BY_ID[a.overlay].color} strokeWidth={1.6} strokeDasharray={a.overlay === "completed" ? undefined : "3 2.5"} />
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
                <path key={m.id} d={outline} {...paint(m)} strokeWidth={0} />
              ))}
              {a.surface.flatMap((m) => m.surfaces!.map((s) => <path key={m.id + s} d={surfaces[s]} {...paint(m)} />))}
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

function FrontalTooth({ item, marks, selected, onSelect, uid, labelY }: ToothProps & { item: FrontalItem; labelY: number }) {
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
    <g {...interactive(t, selected, onSelect, marks.length)}>
      <g transform={`translate(${item.x} ${item.y}) scale(1 ${item.dir}) ${extra}`}>
        <rect x={-s.w / 2} y={-s.rootLen} width={s.w} height={s.rootLen + s.h} fill="transparent" />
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
                    <path key={m.id} d={s.crown} {...paint(m)} strokeWidth={0} />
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

function ToothDetail({ tooth, marks, wide, editor }: { tooth: Tooth; marks: ToothMark[]; wide: boolean; editor?: ChartEditor }) {
  return (
    <div className={`fade ${wide ? "lg:grid lg:grid-cols-[1fr_260px_1fr] lg:items-start lg:gap-8" : ""}`}>
      <div className="flex items-start gap-4 pl-10 lg:pl-0">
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
                {editor && !m.locked && (
                  <button type="button" onClick={() => editor.onRemove(m.id)} aria-label={`حذف ${STATE_BY_ID[m.state].label}`} className="grid h-7 w-7 place-items-center rounded-full text-faint hover:bg-brand-50 hover:text-danger">
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              {m.surfaces && <p className="mt-1 text-muted">سطوح: {m.surfaces.map((s) => surfaceLabel(tooth, s).name).join("، ")}</p>}
              {m.note && <p className="mt-1 text-ink">{m.note}</p>}
              <p className="mt-1 text-xs text-muted">
                {m.by}، {formatJalali(m.date)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {editor && <MarkForm tooth={tooth} editor={editor} />}
      </div>
    </div>
  );
}

export interface ChartEditor {
  onAdd: (input: MarkInput) => Promise<void> | void;
  onRemove: (markId: string) => Promise<void> | void;
  /** the layer new records start on: consultants report, doctors confirm */
  defaultLayer?: Layer;
}

/** Add a record to the selected tooth: what, on which layer, and on which surfaces. */
function MarkForm({ tooth, editor }: { tooth: Tooth; editor: ChartEditor }) {
  const [state, setState] = useState("caries");
  const [layer, setLayer] = useState<Layer>(editor.defaultLayer ?? "reported");
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const needsSurface = STATE_BY_ID[state].scope === "surface";
  const categories: StateCategory[] = ["disease", "restoration", "presence"];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (needsSurface && surfaces.length === 0) {
      setError("دست‌کم یک سطح را انتخاب کنید.");
      return;
    }
    setError(null);
    await editor.onAdd({ fdi: tooth.fdi, state, layer, surfaces: needsSurface ? surfaces : undefined, note });
    setSurfaces([]);
    setNote("");
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-2xl border border-line bg-white p-4">
      <p className="text-sm font-bold text-ink">ثبت مورد جدید</p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
        <label className="block text-xs font-semibold text-muted">
          وضعیت
          <select className="field mt-1 !px-2.5 !py-2 text-sm" value={state} onChange={(e) => setState(e.target.value)}>
            {categories.map((c) => (
              <optgroup key={c} label={CATEGORY_LABEL[c]}>
                {TOOTH_STATES.filter((x) => x.category === c && x.id !== "review").map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-muted">
          لایه
          <select className="field mt-1 !px-2.5 !py-2 text-sm" value={layer} onChange={(e) => setLayer(e.target.value as Layer)}>
            {LAYERS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {needsSurface && (
        <div>
          <p className="text-xs font-semibold text-muted">سطوح درگیر</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {SURFACES.map((sf) => {
              const on = surfaces.includes(sf);
              return (
                <button key={sf} type="button" aria-pressed={on} onClick={() => setSurfaces((cur) => (on ? cur.filter((x) => x !== sf) : [...cur, sf]))} className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line text-muted hover:border-brand-300"}`}>
                  {surfaceLabel(tooth, sf).name}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <input className="field !py-2 text-sm" placeholder="یادداشت (اختیاری)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="یادداشت" />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full !py-2.5 text-sm">
        ثبت روی نمودار
      </button>
    </form>
  );
}

/* ---------- the chart ---------- */

export type ChartView = "occlusal" | "frontal";

export interface ToothChartProps {
  marks: ToothMark[];
  dentition: Dentition;
  view: ChartView;
  /** lets staff add and remove records on the selected tooth */
  editor?: ChartEditor;
  /** turns the chart into a multi-select of teeth, without the details panel */
  picker?: { selected: number[]; onToggle: (fdi: number) => void };
}

export default function ToothChart({ marks, dentition, view, editor, picker }: ToothChartProps) {
  const uid = useId().replace(/:/g, "");
  const [selected, setSelected] = useState<number | null>(null);
  const occlusal = useMemo(() => layoutOcclusal(dentition), [dentition]);
  const frontal = useMemo(() => layoutFrontal(dentition), [dentition]);
  const byTooth = useMemo(() => {
    const map = new Map<number, ToothMark[]>();
    for (const m of marks) map.set(m.fdi, [...(map.get(m.fdi) ?? []), m]);
    return map;
  }, [marks]);
  const scroller = useRef<HTMLDivElement>(null);

  // a tooth of the other dentition cannot stay selected
  const selectedTooth = selected ? toothByFdi(selected) ?? null : null;
  const current = selectedTooth && selectedTooth.dentition === dentition ? selectedTooth : null;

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

  const pick = (fdi: number) => (picker ? picker.onToggle(fdi) : setSelected((s) => (s === fdi ? null : fdi)));
  const isOn = (fdi: number) => (picker ? picker.selected.includes(fdi) : current?.fdi === fdi);
  const none: ToothMark[] = [];
  const currentMarks = current ? byTooth.get(current.fdi) ?? none : none;
  // the frontal view needs the full width, so its details sit underneath instead of beside it
  const wide = view === "frontal";

  return (
    <div className={picker ? "" : wide ? "lg:space-y-6" : "lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8"}>
      <div className="min-w-0">
        {view === "occlusal" ? (
          <svg key={`o-${dentition}`} viewBox={`0 0 ${occlusal.width} ${occlusal.height}`} className="chart mx-auto block w-full max-w-[440px]" direction="ltr" role="group" aria-label="نمودار دندان‌ها، نمای بالا">
            <line x1={occlusal.width / 2} y1={22} x2={occlusal.width / 2} y2={occlusal.height - 22} stroke="#EBE8F1" strokeDasharray="2 4" />
            <text x={occlusal.width / 2} y={occlusal.upperLabelY} textAnchor="middle" className="chart-caption">فک بالا</text>
            <text x={occlusal.width / 2} y={occlusal.lowerLabelY} textAnchor="middle" className="chart-caption">فک پایین</text>
            <text x={6} y={occlusal.upperLabelY} textAnchor="start" className="chart-side">راست بیمار</text>
            <text x={occlusal.width - 6} y={occlusal.upperLabelY} textAnchor="end" className="chart-side">چپ بیمار</text>
            {occlusal.items.map((it) => (
              <OcclusalTooth key={it.tooth.fdi} item={it} marks={byTooth.get(it.tooth.fdi) ?? none} selected={isOn(it.tooth.fdi)} onSelect={() => pick(it.tooth.fdi)} uid={uid} />
            ))}
          </svg>
        ) : (
          <>
            <div ref={scroller} dir="ltr" className="overflow-x-auto pb-2">
              <svg key={`f-${dentition}`} viewBox={`0 0 ${frontal.width} ${frontal.height}`} className={`chart mx-auto block w-full ${dentition === "permanent" ? "min-w-[640px] max-w-[860px]" : "max-w-[560px]"}`} direction="ltr" role="group" aria-label="نمودار دندان‌ها، نمای روبه‌رو">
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
                    onSelect={() => pick(it.tooth.fdi)}
                    uid={uid}
                  />
                ))}
              </svg>
            </div>
            {dentition === "permanent" && <p className="text-center text-xs text-faint lg:hidden">برای دیدن همهٔ دندان‌ها، نمودار را به چپ و راست بکشید.</p>}
          </>
        )}
      </div>

      {/* details: a side panel on wide screens, a sheet that slides up on phones */}
      {!picker && (
      <aside
        aria-label="جزئیات دندان"
        className={`fixed inset-x-0 bottom-[4.25rem] z-30 ${editor ? "max-h-[70vh]" : "max-h-[46vh]"} overflow-y-auto rounded-t-3xl border border-line bg-white p-5 shadow-(--shadow-lift) transition-transform duration-300 ease-(--ease-out) lg:static lg:z-auto lg:max-h-none lg:translate-y-0 lg:rounded-3xl lg:bg-brand-50 lg:shadow-none lg:border-0 ${current ? "translate-y-0" : "translate-y-[calc(100%+5rem)]"}`}
      >
        {current ? (
          <>
            <button type="button" onClick={() => setSelected(null)} aria-label="بستن" className="absolute left-4 top-4 z-10 grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-muted lg:hidden">
              <X size={16} />
            </button>
            <ToothDetail key={current.fdi} tooth={current} marks={currentMarks} wide={wide} editor={editor} />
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
      <p className="mt-4 text-xs leading-6 text-muted">موارد تأییدشده و انجام‌شده پررنگ، و موارد گزارش‌شده، پیشنهادی یا ارجاعی کم‌رنگ و خط‌چین نمایش داده می‌شوند. شماره‌گذاری دندان‌ها بر اساس استاندارد جهانی FDI است.</p>
    </div>
  );
}
