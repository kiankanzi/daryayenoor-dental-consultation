"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, completeProfile, type Gender } from "@/lib/api";
import { JALALI_MONTHS, currentJalaliYear, isValidNationalId, jalaliMonthLength, jalaliToIso, toEn, toFa } from "@/lib/format";
import { useSession, useArea } from "@/components/SessionProvider";
import { CLINIC_NAME, Logo } from "@/components/Brand";

type Errors = Partial<Record<"firstName" | "lastName" | "birth" | "gender" | "nationalId" | "form", string>>;

export default function OnboardingPage() {
  // "ready" is allowed so that saving can move on to the confirmation screen;
  // anyone arriving here with a finished profile is sent home below.
  const ready = useArea("onboarding", "patient");
  const router = useRouter();
  const { user, loading, setUser } = useSession();
  const submitted = useRef(false);
  useEffect(() => {
    if (!loading && user?.profileCompletedAt && !submitted.current) router.replace("/home");
  }, [loading, user, router]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [nationalId, setNationalId] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  // a patient the clinic already knows by name only confirms it
  useEffect(() => {
    if (!user) return;
    setFirstName((v) => v || user.firstName || "");
    setLastName((v) => v || user.lastName || "");
  }, [user]);

  const thisYear = useMemo(() => currentJalaliYear(), []);
  const years = useMemo(() => Array.from({ length: 110 }, (_, i) => thisYear - i), [thisYear]);
  const daysInMonth = month && year ? jalaliMonthLength(Number(year), Number(month)) : 31;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (firstName.trim().length < 2) next.firstName = "نام خود را وارد کنید.";
    if (lastName.trim().length < 2) next.lastName = "نام خانوادگی خود را وارد کنید.";
    const iso = day && month && year ? jalaliToIso(Number(year), Number(month), Number(day)) : null;
    if (!iso) next.birth = "روز، ماه و سال تولد را انتخاب کنید.";
    else if (new Date(iso) > new Date()) next.birth = "تاریخ تولد نمی‌تواند در آینده باشد.";
    if (!gender) next.gender = "جنسیت را انتخاب کنید.";
    if (nationalId.trim() && !isValidNationalId(nationalId)) next.nationalId = "کد ملی باید ۱۰ رقم و معتبر باشد.";
    setErrors(next);
    if (Object.keys(next).length || !iso || !gender) return;
    setBusy(true);
    try {
      const saved = await completeProfile({ firstName, lastName, birthDate: iso, gender, nationalId });
      submitted.current = true;
      setUser(saved);
      router.replace("/welcome");
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : "ذخیرهٔ اطلاعات انجام نشد. دوباره تلاش کنید." });
      setBusy(false);
    }
  }

  if (!ready || (user?.profileCompletedAt && !submitted.current)) return null;
  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p role="alert" className="mt-1.5 text-sm text-danger">
        {errors[k]}
      </p>
    ) : null;

  return (
    <div className="min-h-screen px-5 py-8 sm:py-14">
      <div className="page-in mx-auto max-w-xl">
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <p className="font-bold">{CLINIC_NAME}</p>
        </div>
        <form onSubmit={submit} noValidate className="card mt-6 p-6 sm:p-9">
          <h1 className="text-2xl font-extrabold">اطلاعات پایه</h1>
          <p className="mt-2 text-muted">مشاور و دندانپزشک برای تشکیل پرونده به این اطلاعات نیاز دارند.</p>

          <div className="mt-7 grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="firstName" className="block text-sm font-semibold">
                نام
              </label>
              <input id="firstName" className="field mt-2" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} aria-invalid={!!errors.firstName} autoFocus />
              {err("firstName")}
            </div>
            <div>
              <label htmlFor="lastName" className="block text-sm font-semibold">
                نام خانوادگی
              </label>
              <input id="lastName" className="field mt-2" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} aria-invalid={!!errors.lastName} />
              {err("lastName")}
            </div>
          </div>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">تاریخ تولد</legend>
            <div className="mt-2 grid grid-cols-[1fr_1.4fr_1.2fr] gap-3">
              <select className="field" aria-label="روز تولد" value={day} onChange={(e) => setDay(e.target.value)} aria-invalid={!!errors.birth}>
                <option value="">روز</option>
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {toFa(d)}
                  </option>
                ))}
              </select>
              <select className="field" aria-label="ماه تولد" value={month} onChange={(e) => setMonth(e.target.value)} aria-invalid={!!errors.birth}>
                <option value="">ماه</option>
                {JALALI_MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select className="field" aria-label="سال تولد" value={year} onChange={(e) => setYear(e.target.value)} aria-invalid={!!errors.birth}>
                <option value="">سال</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {toFa(y)}
                  </option>
                ))}
              </select>
            </div>
            {err("birth")}
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">جنسیت</legend>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(
                [
                  ["female", "زن"],
                  ["male", "مرد"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className={`cursor-pointer rounded-[0.875rem] border-[1.5px] px-4 py-3 text-center font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600 ${gender === value ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line text-muted hover:border-brand-300"}`}>
                  <input type="radio" name="gender" value={value} checked={gender === value} onChange={() => setGender(value)} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
            {err("gender")}
          </fieldset>

          <div className="mt-5">
            <label htmlFor="nationalId" className="block text-sm font-semibold">
              کد ملی <span className="font-normal text-muted">(اختیاری)</span>
            </label>
            <input
              id="nationalId"
              className="field mt-2 text-left tracking-wider"
              dir="ltr"
              inputMode="numeric"
              maxLength={10}
              value={toFa(nationalId)}
              onChange={(e) => setNationalId(toEn(e.target.value).replace(/\D/g, "").slice(0, 10))}
              aria-invalid={!!errors.nationalId}
            />
            {err("nationalId")}
          </div>

          {err("form")}
          <button type="submit" className="btn btn-primary mt-8 w-full sm:w-auto sm:min-w-48" disabled={busy}>
            {busy ? "در حال ذخیره…" : "ذخیره و ادامه"}
          </button>
        </form>
      </div>
    </div>
  );
}
