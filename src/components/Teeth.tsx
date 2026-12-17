import { Fragment } from "react";
import { AREA_LABEL, isArea } from "@/lib/teeth";
import { toFa } from "@/lib/format";

/**
 * A tooth named the way a dentist writes it on a chart: its FDI number in the corner of its
 * quadrant (the clinic's small signature, used wherever a tooth is named).
 */
export function ToothNo({ n, size }: { n: number; size?: "lg" }) {
  const quadrant = ((Math.floor(n / 10) - 1) % 4) + 1;
  return (
    <span className="tooth-no" data-q={quadrant} data-size={size} data-tooth-no={n}>
      {toFa(n)}
    </span>
  );
}

/** Where a problem or finding is: its teeth as chart numbers, then any whole areas by name. */
export function Where({ teeth, areas = [], empty }: { teeth: readonly number[]; areas?: readonly string[]; empty?: string }) {
  const named = areas.filter(isArea).map((a) => AREA_LABEL[a]);
  if (!teeth.length && !named.length) return empty ? <span className="text-faint">{empty}</span> : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 align-middle">
      {teeth.length > 0 && <span className="sr-only">دندان </span>}
      {[...teeth].sort((a, b) => a - b).map((t, i) => (
        <Fragment key={t}>
          {i > 0 && <span className="sr-only">، </span>}
          <ToothNo n={t} />
        </Fragment>
      ))}
      {named.map((a, i) => (
        <span key={a}>
          {(i > 0 || teeth.length > 0) && <span className="sr-only">، </span>}
          {a}
        </span>
      ))}
    </span>
  );
}
