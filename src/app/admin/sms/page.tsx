"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, MessageSquareText, X } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { LoadingList } from "@/components/Loading";
import { getSmsSetup, listSms, type SmsEntry, type SmsKind } from "@/lib/api";
import { OTP_TEMPLATE, SMS_TEMPLATES, type SmsTemplate } from "@/lib/sms-templates";
import { formatAgo, formatMobile, toFa } from "@/lib/format";

// The clinic's text messages: what each one says and which server setting holds its sms.ir
// template, and every message the clinic sent or would have sent.

const STATUS: Record<SmsEntry["status"], [string, string]> = {
  waiting: ["در انتظار ارسال", "bg-amber-500"],
  sending: ["در حال ارسال", "bg-amber-500"],
  sent: ["فرستاده شد", "bg-emerald-600"],
  failed: ["فرستاده نشد", "bg-danger"],
  skipped: ["فرستاده نشد", "bg-line-strong"],
};

export default function SmsPage() {
  const [entries, setEntries] = useState<SmsEntry[] | null>(null);
  const [setup, setSetup] = useState<{ live: boolean; templates: Record<string, boolean> } | null>(null);
  useEffect(() => {
    Promise.all([listSms(), getSmsSetup()])
      .then(([e, s]) => {
        setEntries(e);
        setSetup(s);
      })
      .catch(() => {});
  }, []);

  return (
    <>
      <Link href="/admin/settings" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowRight size={16} />
        تنظیمات
      </Link>
      <PageHeader title="پیامک‌ها" text="پیامک‌هایی که کلینیک می‌فرستد، متن پیشنهادی هر کدام برای ثبت در sms.ir، و پیامک‌هایی که فرستاده شده است." />

      <section className="card p-5 sm:p-7" style={{ "--i": 1 } as CSSProperties} data-sms-setup>
        <h2 className="text-lg font-semibold">قالب‌های پیامک</h2>
        <p className="mt-2 text-sm leading-7 text-muted">
          هر پیامک یک قالب در پنل sms.ir است. متن هر قالب را همان‌طور که اینجا آمده (با پارامترهای میان دو علامت #) در sms.ir ثبت کنید و پس از تأیید، شمارهٔ قالب را در تنظیمات سرور با نامی که کنار آن آمده قرار دهید. پیامکی که شمارهٔ قالبش تنظیم نشده، فرستاده نمی‌شود.
        </p>
        <p className="mt-3 flex items-start gap-2 text-sm leading-7" role="status">
          <span className={`mt-2.5 h-2 w-2 shrink-0 rounded-full ${setup?.live ? "bg-emerald-600" : "bg-amber-500"}`} aria-hidden="true" />
          {setup === null ? "…" : setup.live ? "ارسال پیامک روی سرور فعال است." : "ارسال پیامک هنوز فعال نیست: پیامک‌ها فقط در فهرست پایین ثبت می‌شوند و فرستاده نمی‌شوند."}
        </p>
        <ul className="mt-5 grid gap-3 lg:grid-cols-2">
          <TemplateCard t={OTP_TEMPLATE} ready={setup?.live} />
          {(Object.keys(SMS_TEMPLATES) as SmsKind[]).map((k) => (
            <TemplateCard key={k} t={SMS_TEMPLATES[k]} ready={setup ? setup.templates[k] === true : undefined} />
          ))}
        </ul>
      </section>

      <section className="card p-5 sm:p-7" style={{ "--i": 2 } as CSSProperties} data-sms-log>
        <h2 className="text-lg font-semibold">پیامک‌های اخیر</h2>
        <p className="mt-1 text-sm text-muted">آخرین ۵۰۰ پیامک. کد ورود هیچ‌وقت اینجا نمی‌آید.</p>
        {entries === null ? (
          <LoadingList />
        ) : entries.length === 0 ? (
          <EmptyState compact icon={MessageSquareText} title="هنوز پیامکی نیست" text="وقتی بیماری ثبت‌نام کند، نوبتی رزرو شود یا پزشک نتیجه‌ای بفرستد، پیامک آن اینجا ثبت می‌شود." />
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {entries.map((m) => {
              const t = SMS_TEMPLATES[m.kind];
              const [label, dot] = m.status === "waiting" && setup && !setup.live ? (["ارسال پیامک فعال نیست", "bg-line-strong"] as const) : STATUS[m.status];
              return (
                <li key={m.id} className="py-3.5" data-sms={m.kind}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{t?.label ?? m.kind}</span>
                    <span dir="ltr" className="text-sm text-muted nums">{formatMobile(m.mobile)}</span>
                    <span className="tag">
                      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
                      {label}
                    </span>
                    <span className="ms-auto text-[0.8125rem] text-faint">{formatAgo(m.at)}</span>
                  </div>
                  <p className="mt-1 text-sm leading-7 text-muted">{fill(t?.text ?? "", m.params)}</p>
                  {m.note && <p className="text-[0.8125rem] text-faint">{m.note}</p>}
                </li>
              );
            })}
          </ul>
        )}
        {entries && entries.length > 0 && <p className="mt-2 text-[0.8125rem] text-faint">{toFa(entries.length)} پیامک</p>}
      </section>
    </>
  );
}

/** The template's text with this message's values in place of its parameters. */
const fill = (text: string, params: Record<string, string>) => text.replace(/#([A-Z_]+)#/g, (_, k: string) => params[k] ?? `#${k}#`);

function TemplateCard({ t, ready }: { t: SmsTemplate; ready: boolean | undefined }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(t.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // the text stays selectable on the card
    }
  }
  return (
    <li className="rounded-xl border border-line p-4" data-template={t.env}>
      <div className="flex items-start gap-2">
        <div className="min-w-0">
          <p className="font-medium">{t.label}</p>
          <p className="text-[0.8125rem] text-faint">گیرنده: {t.to}</p>
        </div>
        <span className="tag ms-auto shrink-0">
          {ready ? <Check size={13} className="text-emerald-600" /> : <X size={13} />}
          {ready === undefined ? "…" : ready ? "تنظیم شده" : "تنظیم نشده"}
        </span>
      </div>
      <p className="mt-3 select-all rounded-lg bg-canvas px-3 py-2.5 text-sm leading-7">{t.text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.8125rem] text-faint">
        <code dir="ltr" className="rounded-md bg-raised px-1.5 py-0.5 text-ink">{t.env}</code>
        <span>پارامترها:</span>
        {t.params.map((p) => (
          <code key={p} dir="ltr" className="rounded-md bg-raised px-1.5 py-0.5 text-muted">
            {p}
          </code>
        ))}
        <button type="button" onClick={copy} className="btn btn-line ms-auto !min-h-9 !px-3 !py-1.5 text-[0.8125rem]">
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "کپی شد" : "کپی متن"}
        </button>
      </div>
    </li>
  );
}
