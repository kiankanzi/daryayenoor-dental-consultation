"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, CircleHelp } from "lucide-react";
import { ApiError, completeProfile, displayName, listDoctors, type Gender, type User } from "@/lib/api";
import { currentJalaliYear, toFa } from "@/lib/format";
import { useSession, useArea } from "@/components/SessionProvider";
import { CLINIC_NAME, Logo } from "@/components/Brand";
import { Loading } from "@/components/Loading";

type Errors = Partial<Record<"firstName" | "lastName" | "year" | "gender" | "form", string>>;

export default function OnboardingPage() {
  // "patient" is allowed so that saving can move on to the confirmation screen;
  // anyone arriving here with a finished profile is sent home below.
  const ready = useArea("onboarding", "patient");
  const router = useRouter();
  const { user, loading, setUser } = useSession();
  const submitted = useRef(false);
  useEffect(() => {
    if (!loading && user?.profileCompletedAt && !submitted.current) router.replace("/home");
  }, [loading, user, router]);
  const [step, setStep] = useState<1 | 2>(1);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [year, setYear] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [doctors, setDoctors] = useState<User[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const clear = (k: keyof Errors) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  const [busy, setBusy] = useState(false);
  // a patient the clinic already knows by name only confirms it
  useEffect(() => {
    if (!user) return;
    setFirstName((v) => v || user.firstName || "");
    setLastName((v) => v || user.lastName || "");
    listDoctors()
      .then((list) => setDoctors(list.filter((d) => !d.disabledAt)))
      .catch(() => {});
  }, [user]);

  const thisYear = useMemo(() => currentJalaliYear(), []);
  const years = useMemo(() => Array.from({ length: 110 }, (_, i) => thisYear - i), [thisYear]);

  function next(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (firstName.trim().length < 2) found.firstName = "نام خود را وارد کنید.";
    if (lastName.trim().length < 2) found.lastName = "نام خانوادگی خود را وارد کنید.";
    if (!year) found.year = "سال تولد را انتخاب کنید.";
    if (!gender) found.gender = "جنسیت را انتخاب کنید.";
    setErrors(found);
    if (Object.keys(found).length === 0) setStep(2);
  }

  /** `preferred` is the chosen doctor, or nothing when the patient is not sure. */
  async function finish(preferred?: string) {
    if (!gender || !year) return setStep(1);
    setBusy(true);
    setErrors({});
    try {
      const saved = await completeProfile({ firstName, lastName, birthYear: Number(year), gender, preferredDoctorId: preferred });
      submitted.current = true;
      setUser(saved);
      router.replace("/welcome");
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : "ذخیرهٔ اطلاعات انجام نشد. دوباره تلاش کنید." });
      setBusy(false);
    }
  }

  if (!ready || (user?.profileCompletedAt && !submitted.current)) return <Loading full />;
  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p role="alert" className="mt-1.5 text-sm text-danger">
        {errors[k]}
      </p>
    ) : null;

  return (
    <main className="min-h-screen px-5 py-8 sm:py-14">
      <div className="page-in mx-auto max-w-xl">
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <p className="font-bold">{CLINIC_NAME}</p>
          <p className="mr-auto text-sm text-muted">
            <span className="sr-only">گام </span>
            {toFa(step)} از ۲
          </p>
        </div>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-brand-100" aria-hidden="true">
          <div className="h-full rounded-full bg-brand-600 transition-[width] duration-500 ease-(--ease-out)" style={{ width: step === 1 ? "50%" : "100%" }} />
        </div>

        {step === 1 ? (
          <form key="details" onSubmit={next} noValidate className="card fade mt-5 p-6 sm:p-9">
            <h1 className="text-2xl font-extrabold">اطلاعات پایه</h1>
            <p className="mt-2 text-muted">فقط همین چهار مورد برای تشکیل پرونده لازم است.</p>

            <div className="mt-7 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className="block text-sm font-semibold">
                  نام
                </label>
                <input id="firstName" className="field mt-2" autoComplete="given-name" value={firstName} onChange={(e) => { setFirstName(e.target.value); clear("firstName"); }} aria-invalid={!!errors.firstName} autoFocus />
                {err("firstName")}
              </div>
              <div>
                <label htmlFor="lastName" className="block text-sm font-semibold">
                  نام خانوادگی
                </label>
                <input id="lastName" className="field mt-2" autoComplete="family-name" value={lastName} onChange={(e) => { setLastName(e.target.value); clear("lastName"); }} aria-invalid={!!errors.lastName} />
                {err("lastName")}
              </div>
              <div>
                <label htmlFor="birthYear" className="block text-sm font-semibold">
                  سال تولد
                </label>
                <select id="birthYear" className="field mt-2" value={year} onChange={(e) => { setYear(e.target.value); clear("year"); }} aria-invalid={!!errors.year}>
                  <option value="">انتخاب کنید</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {toFa(y)}
                    </option>
                  ))}
                </select>
                {err("year")}
              </div>
              <div>
                <label htmlFor="gender" className="block text-sm font-semibold">
                  جنسیت
                </label>
                <select id="gender" className="field mt-2" value={gender} onChange={(e) => { setGender(e.target.value as Gender | ""); clear("gender"); }} aria-invalid={!!errors.gender}>
                  <option value="">انتخاب کنید</option>
                  <option value="female">زن</option>
                  <option value="male">مرد</option>
                </select>
                {err("gender")}
              </div>
            </div>

            <button type="submit" className="btn btn-primary mt-8 w-full sm:w-auto sm:min-w-48">
              ادامه
            </button>
          </form>
        ) : (
          <section key="doctor" className="card fade mt-5 p-6 sm:p-9">
            <h1 className="text-2xl font-extrabold leading-10">ترجیح می‌دهید با کدام پزشک صحبت کنید؟</h1>
            <p className="mt-2 leading-8 text-muted">اگر مطمئن نیستید، اکانت منیجر پس از شنیدن مشکل شما پزشک مناسب را پیشنهاد می‌دهد.</p>

            <div role="radiogroup" aria-label="پزشک دلخواه" className="mt-6 space-y-3">
              {doctors.map((d) => {
                const on = doctorId === d.id;
                return (
                  <button key={d.id} type="button" role="radio" aria-checked={on} onClick={() => setDoctorId(on ? "" : d.id)} className={`flex w-full items-center gap-4 rounded-2xl border-[1.5px] px-4 py-3.5 text-right transition-colors ${on ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-300"}`}>
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full font-bold ${on ? "bg-brand-600 text-white" : "bg-brand-100 text-brand-700"}`}>{on ? <Check size={20} strokeWidth={3} /> : d.firstName?.[0]}</span>
                    <span className="min-w-0">
                      <span className="block font-bold">{displayName(d)}</span>
                      {d.specialty && <span className="block text-sm text-muted">{d.specialty}</span>}
                    </span>
                  </button>
                );
              })}
            </div>

            {err("form")}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-primary min-w-40 flex-1 sm:flex-none" disabled={busy || !doctorId} onClick={() => finish(doctorId)}>
                {busy && doctorId ? "در حال ذخیره…" : "پایان ثبت‌نام"}
              </button>
              <button type="button" className="btn min-w-40 flex-1 border-[1.5px] border-line bg-white text-ink hover:border-brand-300 hover:text-brand-600 sm:flex-none" disabled={busy} onClick={() => finish()}>
                <CircleHelp size={18} />
                مطمئن نیستم
              </button>
              <button type="button" className="btn btn-quiet sm:mr-auto" disabled={busy} onClick={() => setStep(1)}>
                <ArrowRight size={17} />
                بازگشت
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
