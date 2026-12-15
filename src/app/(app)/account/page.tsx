"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Wallet } from "lucide-react";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { PaymentList } from "@/components/records";
import { useMode } from "@/components/useMode";
import { displayName, getPerson, listPayments, logout, resetDemo, type Payment, type User } from "@/lib/api";
import { ageFromBirthYear, formatJalali, formatMobile, toFa } from "@/lib/format";
import { Loading } from "@/components/Loading";

export default function AccountPage() {
  const { user, setUser } = useSession();
  const router = useRouter();
  const mode = useMode();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [preferred, setPreferred] = useState<User | null>(null);
  useEffect(() => {
    if (!user) return;
    listPayments(user.id).then(setPayments);
    if (user.preferredDoctorId) getPerson(user.preferredDoctorId).then(setPreferred, () => {});
  }, [user]);
  if (!user) return <Loading />;
  const age = user.birthYear ? ageFromBirthYear(user.birthYear) : null;

  async function signOut() {
    await logout();
    setUser(null);
    router.replace("/login");
  }
  async function reset() {
    if (!window.confirm("همهٔ اطلاعات آزمایشی ذخیره‌شده در این مرورگر پاک می‌شود. ادامه می‌دهید؟")) return;
    await resetDemo();
    setUser(null);
    router.replace("/login");
  }

  return (
    <>
      <PageHeader title="حساب کاربری" />
      <section className="card p-6 sm:p-8" style={{ "--i": 1 } as CSSProperties}>
        <div className="flex items-center gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-brand-100 text-2xl font-bold text-brand-700">{user.firstName?.[0]}</span>
          <div>
            <p className="text-xl font-extrabold">
              {user.firstName} {user.lastName}
            </p>
            <p dir="ltr" className="text-right text-muted">
              {formatMobile(user.mobile)}
            </p>
          </div>
        </div>
        <dl className="mt-7 grid gap-x-8 gap-y-5 border-t border-line pt-6 sm:grid-cols-2">
          <Row label="سال تولد" value={user.birthYear ? `${toFa(user.birthYear)}${age !== null ? ` (${toFa(age)} ساله)` : ""}` : "ثبت نشده"} />
          <Row label="جنسیت" value={user.gender === "female" ? "زن" : "مرد"} />
          <Row label="پزشک دلخواه" value={preferred ? displayName(preferred) : user.preferredDoctorId ? "…" : "انتخاب نشده"} />
          <Row label="تاریخ عضویت" value={formatJalali(user.createdAt)} />
        </dl>
      </section>

      <section className="card" style={{ "--i": 2 } as CSSProperties}>
        <h2 className="px-6 pt-6 text-lg font-extrabold sm:px-8 sm:pt-8">پرداخت‌ها</h2>
        {payments.length === 0 ? (
          <EmptyState icon={Wallet} title="پرداختی ثبت نشده است" text="هزینهٔ مشاوره و پرداخت‌هایی که کلینیک ثبت می‌کند، اینجا نمایش داده می‌شود." />
        ) : (
          <div className="px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
            <PaymentList payments={payments} />
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-center gap-4" style={{ "--i": 3 } as CSSProperties}>
        <button type="button" onClick={signOut} className="btn border border-line bg-white text-ink hover:border-brand-200">
          <LogOut size={18} className="-scale-x-100" />
          خروج از حساب
        </button>
        {/* only in the browser-only demo, where the data is this browser's own */}
        {mode && !mode.server && (
          <button type="button" onClick={reset} className="text-sm font-semibold text-muted underline underline-offset-4 hover:text-danger">
            پاک کردن اطلاعات آزمایشی این مرورگر
          </button>
        )}
      </section>
    </>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}
