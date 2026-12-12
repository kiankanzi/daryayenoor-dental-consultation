"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Ban, Pencil, RotateCcw, UserPlus } from "lucide-react";
import PersonForm from "@/components/admin/PersonForm";
import { useSession } from "@/components/SessionProvider";
import { PageHeader } from "@/components/ui";
import { ApiError, createUser, displayName, listUsers, setUserActive, updateUser, type Role, type User } from "@/lib/api";
import { WEEKDAYS, formatMobile, formatToman } from "@/lib/format";

const GROUPS: { role: Role; title: string; one: string; hint: string }[] = [
  { role: "doctor", title: "پزشکان", one: "پزشک", hint: "پزشک پس از ورود، ساعات کاری خود را تعیین می‌کند؛ تا آن زمان نوبتی برای او قابل رزرو نیست." },
  { role: "consultant", title: "اکانت منیجرها", one: "اکانت منیجر", hint: "اکانت منیجر بیماران تازه را از صف انتظار می‌پذیرد و پرونده و نوبت‌هایشان را پیگیری می‌کند." },
  { role: "admin", title: "مدیران", one: "مدیر", hint: "مدیر به همهٔ بیماران و همهٔ بخش‌های مدیریت دسترسی دارد." },
];

export default function UsersPage() {
  const { user } = useSession();
  const [users, setUsers] = useState<User[] | null>(null);
  const [adding, setAdding] = useState<Role | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => listUsers().then(setUsers), []);
  useEffect(() => {
    load();
  }, [load]);

  async function toggle(u: User) {
    const off = !u.disabledAt;
    if (off && !window.confirm(`${displayName(u)} دیگر نمی‌تواند وارد برنامه شود و سوابق او باقی می‌ماند. ${u.role === "doctor" ? "نوبت‌های پیش روی او لغو می‌شود و به بیماران و اکانت منیجرها خبر داده می‌شود. " : u.role === "consultant" ? "بیماران او به صف انتظار اکانت منیجر برمی‌گردند. " : ""}ادامه می‌دهید؟`)) return;
    try {
      await setUserActive(u.id, !off);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تغییر انجام نشد.");
    }
    load();
  }

  if (!users || !user) return <PageHeader title="کارکنان" />;
  return (
    <>
      <PageHeader title="کارکنان" text="پزشکان، اکانت منیجرها و مدیران کلینیک. هر کس با شماره موبایل خود و کد پیامکی وارد می‌شود." />
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
      {GROUPS.map(({ role, title, one, hint }, i) => {
        const people = users.filter((u) => u.role === role);
        return (
          <section key={role} className="card p-5 sm:p-7" style={{ "--i": i + 1 } as CSSProperties} data-role={role}>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-extrabold">{title}</h2>
              <button
                type="button"
                className="btn btn-quiet mr-auto !py-2 text-sm"
                onClick={() => {
                  setAdding(adding === role ? null : role);
                  setEditing(null);
                }}
              >
                <UserPlus size={16} />
                افزودن {one}
              </button>
            </div>
            {adding === role && (
              <div className="mt-4">
                <PersonForm
                  role={role}
                  submitLabel={`افزودن ${one}`}
                  onCancel={() => setAdding(null)}
                  onSubmit={async (input) => {
                    await createUser(role, input);
                    setAdding(null);
                    load();
                  }}
                />
                <p className="mt-2 text-xs leading-6 text-muted">{hint}</p>
              </div>
            )}
            <ul className="mt-2 divide-y divide-line">
              {people.map((u) => (
                <li key={u.id} className="py-4">
                  <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${u.disabledAt ? "opacity-55" : ""}`}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{u.firstName?.[0]}</span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-bold">
                        {displayName(u)}
                        {u.id === user.id && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">شما</span>}
                        {u.disabledAt && <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-semibold text-muted">غیرفعال</span>}
                      </p>
                      <p className="text-sm text-muted">
                        {u.specialty && <>{u.specialty}، </>}
                        <span dir="ltr">{formatMobile(u.mobile)}</span>
                      </p>
                      {role === "doctor" && (
                        <p className="text-xs text-muted">
                          هزینهٔ مشاوره: {formatToman(u.fee ?? 0)}، {u.hours?.length ? `روزهای کاری: ${[6, 0, 1, 2, 3, 4, 5].filter((d) => u.hours!.some((h) => h.day === d)).map((d) => WEEKDAYS[d]).join("، ")}` : "ساعات کاری تعیین نشده است"}
                        </p>
                      )}
                    </div>
                    <div className="mr-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(editing === u.id ? null : u.id);
                          setAdding(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:bg-brand-50 hover:text-brand-600"
                      >
                        <Pencil size={14} />
                        ویرایش
                      </button>
                      {u.id !== user.id && (
                        <button type="button" onClick={() => toggle(u)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold hover:bg-brand-50 ${u.disabledAt ? "text-emerald-700" : "text-muted hover:text-danger"}`}>
                          {u.disabledAt ? <RotateCcw size={14} /> : <Ban size={14} />}
                          {u.disabledAt ? "فعال کردن" : "غیرفعال کردن"}
                        </button>
                      )}
                    </div>
                  </div>
                  {editing === u.id && (
                    <div className="mt-3">
                      <PersonForm
                        role={role}
                        person={u}
                        submitLabel="ذخیرهٔ تغییرات"
                        onCancel={() => setEditing(null)}
                        onSubmit={async (input) => {
                          await updateUser(u.id, input);
                          setEditing(null);
                          load();
                        }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
