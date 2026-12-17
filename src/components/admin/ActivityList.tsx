import type { Activity, Role } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

const ROLE: Record<Role, string> = { admin: "مدیر", consultant: "اکانت منیجر", doctor: "پزشک", patient: "بیمار" };

/** Who did what, and for which patient. `own` is for a patient reading their own record: the patient's name is left out. */
export default function ActivityList({ items, own }: { items: Activity[]; own?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-3 text-[0.9375rem]">
          <span className="font-medium">{own && a.role === "patient" ? "شما" : a.actor}</span>
          {!(own && a.role === "patient") && <span className="text-sm text-faint">{ROLE[a.role]}</span>}
          <span className="min-w-0 leading-7">{a.text}</span>
          {!own && a.patient && a.patientId !== a.actorId && <span className="text-muted">(بیمار: {a.patient})</span>}
          <span className="nums ms-auto whitespace-nowrap text-[0.8125rem] text-faint">{formatDateTime(a.at)}</span>
        </li>
      ))}
    </ul>
  );
}
