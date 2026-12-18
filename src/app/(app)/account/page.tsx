"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Compass, LogOut, Wallet } from "lucide-react";
import { TOUR_AGAIN } from "@/components/patient-tour";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { PaymentList } from "@/components/records";
import { getPerson, listPayments, logout, type Payment } from "@/lib/api";
import { ageFromBirthYear, formatJalali, formatMobile, toFa } from "@/lib/format";
import { Loading } from "@/components/Loading";

export default function AccountPage() {
  const { user, setUser } = useSession();
  const router = useRouter();
  const [payments, setPayments] = useState<Payment[]>([]);
  // older accounts chose a doctor; for them the doctor's specialty is what is shown
  const [legacy, setLegacy] = useState<string>();
  useEffect(() => {
    if (!user) return;
    listPayments(user.id).then(setPayments);
    if (!user.preferredSpecialty && user.preferredDoctorId) getPerson(user.preferredDoctorId).then((d) => setLegacy(d?.specialty), () => {});
  }, [user]);
  if (!user) return <Loading />;
  const age = user.birthYear ? ageFromBirthYear(user.birthYear) : null;

  async function signOut() {
    await logout();
    setUser(null);
    router.replace("/login");
  }
  return (
    <>
      <PageHeader title="حساب کاربری" />
      <section className="card p-6 sm:p-8" style={{ "--i": 1 } as CSSProperties}>
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-semibold text-brand-800">{user.firstName?.[0]}</span>
          <div>
            <p className="text-xl font-semibold">
              {user.firstName} {user.lastName}
            </p>
            <p dir="ltr" className="nums text-end text-muted">
              {formatMobile(user.mobile)}
            </p>
          </div>
        </div>
        <dl className="mt-7 grid gap-x-8 gap-y-5 border-t border-line pt-6 sm:grid-cols-2">
          <Row label="سال تولد" value={user.birthYear ? `${toFa(user.birthYear)}${age !== null ? ` (${toFa(age)} ساله)` : ""}` : "ثبت نشده"} />
          <Row label="جنسیت" value={user.gender === "female" ? "زن" : "مرد"} />
          <Row label="تخصص دلخواه" value={user.preferredSpecialty ?? legacy ?? (user.preferredDoctorId ? "…" : "انتخاب نشده")} />
          <Row label="تاریخ عضویت" value={formatJalali(user.createdAt)} />
        </dl>
      </section>

      <section className="card" style={{ "--i": 2 } as CSSProperties}>
        <h2 className="px-6 pt-6 text-lg font-semibold sm:px-8 sm:pt-8">پرداخت‌ها</h2>
        {payments.length === 0 ? (
          <EmptyState icon={Wallet} title="پرداختی ثبت نشده است" text="هزینهٔ مشاوره و پرداخت‌هایی که کلینیک ثبت می‌کند، اینجا نمایش داده می‌شود." />
        ) : (
          <div className="px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
            <PaymentList payments={payments} />
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-center gap-3" style={{ "--i": 3 } as CSSProperties}>
        <button
          type="button"
          className="btn btn-line"
          data-tour-again
          onClick={() => {
            try {
              sessionStorage.setItem(TOUR_AGAIN, "1");
            } catch {}
            router.push("/home");
          }}
        >
          <Compass size={18} />
          دیدن دوبارهٔ راهنمای پنل
        </button>
        <button type="button" onClick={signOut} className="btn btn-line">
          <LogOut size={18} className="-scale-x-100" />
          خروج از حساب
        </button>
      </section>
    </>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-faint">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
