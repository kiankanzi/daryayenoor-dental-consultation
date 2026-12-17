"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import ActivityList from "@/components/admin/ActivityList";
import { PageHeader } from "@/components/ui";
import { listActivity, type Activity } from "@/lib/api";
import { toFa } from "@/lib/format";

export default function ActivityPage() {
  const [items, setItems] = useState<Activity[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    listActivity().then(setItems);
  }, []);
  const shown = useMemo(() => {
    const q = query.trim();
    if (!items || !q) return items;
    return items.filter((a) => a.actor.includes(q) || a.text.includes(q) || (a.patient ?? "").includes(q));
  }, [items, query]);

  return (
    <>
      <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowRight size={16} />
        نمای کلی
      </Link>
      <PageHeader title="فعالیت‌ها" text="چه کسی، چه کاری و برای کدام بیمار انجام داده است. آخرین ۵۰۰ مورد نگه داشته می‌شود." />
      <section className="card p-4 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
        <label className="relative block">
          <span className="sr-only">جست‌وجو در فعالیت‌ها</span>
          <Search size={18} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-faint" />
          <input className="field !pr-11" placeholder="جست‌وجو با نام شخص، نام بیمار یا متن" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {shown && (shown.length === 0 ? <p className="px-2 py-10 text-center text-muted">موردی پیدا نشد.</p> : <ActivityList items={shown} />)}
        {shown && shown.length > 0 && <p className="mt-3 text-[0.8125rem] text-faint">{toFa(shown.length)} مورد</p>}
      </section>
    </>
  );
}
