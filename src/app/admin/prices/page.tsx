"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Plus, Trash2 } from "lucide-react";
import { PageHeader, Switch } from "@/components/ui";
import { ApiError, addTreatment, listTreatments, removeTreatment, setTreatment, type CatalogItem } from "@/lib/api";
import { amountDigits as digits, formatAmount, formatToman, toFa } from "@/lib/format";

const shown = (d: string) => (d === "" ? "" : formatAmount(Number(d)));

export default function PricesPage() {
  const [items, setItems] = useState<CatalogItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    listTreatments().then(setItems);
  }, []);

  async function run(work: () => Promise<CatalogItem[]>) {
    try {
      setItems(await work());
      setError(null);
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "ذخیره انجام نشد.");
      return false;
    }
  }

  if (!items) return <PageHeader title="تعرفه‌ها" />;
  const list = items.filter((t) => t.id !== "other");
  const priced = list.filter((t) => t.price !== undefined).length;

  return (
    <>
      <PageHeader title="تعرفه‌ها" text="فهرست درمان‌ها و تعرفهٔ معمول هر کدام. پزشک هنگام نوشتن طرح درمان از همین فهرست انتخاب می‌کند و تعرفه به‌عنوان هزینهٔ پیشنهادی وارد می‌شود." />

      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties}>
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-lg font-extrabold">درمان‌ها</h2>
          <p className="mr-auto text-sm text-muted">
            تعرفهٔ {toFa(priced)} درمان از {toFa(list.length)} درمان وارد شده است
          </p>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        <ul className="mt-2 divide-y divide-line">
          {list.map((t) => (
            <PriceRow key={t.id} item={t} onPrice={(price) => run(() => setTreatment(t.id, { price }))} onActive={(active) => run(() => setTreatment(t.id, { active }))} onRemove={() => window.confirm(`«${t.label}» از فهرست حذف می‌شود. طرح‌های درمانی که آن را دارند تغییری نمی‌کنند. ادامه می‌دهید؟`) && run(() => removeTreatment(t.id))} />
          ))}
        </ul>
        <p className="mt-4 text-xs leading-6 text-muted">درمانی که خاموش شود دیگر در فهرست انتخاب پزشک نمی‌آید. پزشک همیشه می‌تواند با گزینهٔ «سایر» درمانی خارج از فهرست بنویسد، و هزینهٔ هر مورد را برای همان بیمار تغییر دهد.</p>
      </section>

      <AddForm onAdd={(input) => run(() => addTreatment(input))} />
    </>
  );
}

function PriceRow({ item, onPrice, onActive, onRemove }: { item: CatalogItem; onPrice: (price: number | null) => Promise<boolean>; onActive: (active: boolean) => void; onRemove: () => void }) {
  const saved = item.price !== undefined ? String(item.price) : "";
  const [value, setValue] = useState(saved);
  const changed = value !== saved;
  return (
    <li className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 ${item.active ? "" : "opacity-60"}`} data-treatment={item.id}>
      <div className="order-1 min-w-0 flex-1 basis-32">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {item.label}
          {item.custom && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">افزودهٔ کلینیک</span>}
        </p>
        <p className="text-xs text-muted">{item.tooth ? "برای یک دندان مشخص" : "کلی، بدون نیاز به دندان مشخص"}</p>
      </div>
      <div className="order-3 flex w-full items-center gap-2 sm:order-2 sm:w-auto">
        <input aria-label={`تعرفهٔ ${item.label} به تومان`} className="field !w-auto min-w-0 flex-1 !py-2 text-left text-sm tabular-nums sm:!w-36 sm:flex-none" dir="ltr" inputMode="numeric" placeholder="تعیین نشده" value={shown(value)} onChange={(e) => setValue(digits(e.target.value))} />
        <span className="text-sm text-muted">تومان</span>
        <button type="button" className={`btn btn-primary !px-3.5 !py-2 text-sm ${changed ? "" : "max-sm:!hidden sm:invisible"}`} disabled={!changed} onClick={() => onPrice(value === "" ? null : Number(value))}>
          ذخیره
        </button>
      </div>
      <div className="order-2 sm:order-3">
        <Switch label="فعال" name={`نمایش «${item.label}» در فهرست درمان‌ها`} checked={item.active} onChange={onActive} />
      </div>
      {item.custom ? (
        <button type="button" aria-label={`حذف ${item.label}`} onClick={onRemove} className="order-2 grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-brand-50 hover:text-danger sm:order-4">
          <Trash2 size={15} />
        </button>
      ) : (
        <span className="order-4 hidden w-8 sm:block" />
      )}
    </li>
  );
}

function AddForm({ onAdd }: { onAdd: (input: { label: string; price?: number; tooth: boolean }) => Promise<boolean> }) {
  const [label, setLabel] = useState("");
  const [price, setPrice] = useState("");
  const [tooth, setTooth] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await onAdd({ label, price: price === "" ? undefined : Number(price), tooth })) {
      setLabel("");
      setPrice("");
      setTooth(false);
    }
  }
  return (
    <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties}>
      <h2 className="text-lg font-extrabold">افزودن درمان به فهرست</h2>
      <form onSubmit={submit} noValidate className="mt-4 grid gap-3 sm:grid-cols-[1.6fr_1fr_auto] sm:items-end">
        <label className="block text-sm font-semibold">
          نام درمان
          <input className="field mt-2" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="مثلاً: نایت‌گارد" />
        </label>
        <label className="block text-sm font-semibold">
          تعرفه (تومان) <span className="font-normal text-muted">(اختیاری)</span>
          <input className="field mt-2 text-left tabular-nums" dir="ltr" inputMode="numeric" value={shown(price)} onChange={(e) => setPrice(digits(e.target.value))} />
        </label>
        <button type="submit" className="btn btn-primary">
          <Plus size={18} />
          افزودن
        </button>
        <div className="sm:col-span-3">
          <Switch label="این درمان روی یک دندان مشخص انجام می‌شود" checked={tooth} onChange={setTooth} />
          {price !== "" && <p className="mt-2 text-sm text-muted">{formatToman(Number(price))}</p>}
        </div>
      </form>
    </section>
  );
}
