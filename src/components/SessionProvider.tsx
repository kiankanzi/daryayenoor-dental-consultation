"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, DATA_CHANGED, getCurrentUser, type User } from "@/lib/api";

interface Session {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
}

const Ctx = createContext<Session>({ user: null, loading: true, setUser: () => {} });

/**
 * What decides which pages a person may open: who they are and, for a patient, whether they have an
 * account manager and whether that account manager has spoken to them. The stored person is read
 * again only when one of these changes.
 */
const stamp = (u: User | null) => (u ? [u.id, u.profileCompletedAt, u.consultantId, u.contactedAt].join("|") : null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    // The session can end outside this page: signing out in another tab or on another device, or
    // the clinic closing the account. Looking again when the stored data changes sends the person
    // back to login instead of leaving empty screens behind.
    let current: string | null | undefined;
    const check = () =>
      getCurrentUser()
        .then((u) => {
          setLoading(false);
          const now = stamp(u);
          if (current !== undefined && now === current) return;
          current = now;
          setUserState(u);
        })
        .catch((e) => {
          setLoading(false);
          // with a server the usual cause is the connection; in the browser-only demo, the browser's storage
          if (current === undefined) setFailed(e instanceof ApiError ? e.message : STORAGE_BLOCKED);
        });
    check();
    const visible = () => document.visibilityState === "visible" && check();
    // the clinic changes a patient's access while the patient is looking: an account manager takes
    // them on, then records the call that opens the whole panel
    const timer = window.setInterval(visible, 5000);
    window.addEventListener("storage", check);
    window.addEventListener(DATA_CHANGED, check);
    document.addEventListener("visibilitychange", visible);
    const sync = (e: Event) => {
      current = (e as CustomEvent<string | null>).detail;
    };
    window.addEventListener(SESSION_SET, sync);
    // A screen that asks for something after the session has ended, or while the connection is
    // down, is refused. Where no screen was waiting to show that refusal, look at the session
    // again (an ended one leads to login) instead of leaving an error behind.
    const refused = (e: PromiseRejectionEvent) => {
      if (!(e.reason instanceof ApiError)) return;
      e.preventDefault();
      console.debug("[clinic] refused:", e.reason.message);
      check();
    };
    window.addEventListener("unhandledrejection", refused);
    return () => {
      window.removeEventListener("unhandledrejection", refused);
      window.clearInterval(timer);
      window.removeEventListener("storage", check);
      window.removeEventListener(DATA_CHANGED, check);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener(SESSION_SET, sync);
    };
  }, []);

  const setUser = useCallback((u: User | null) => {
    window.dispatchEvent(new CustomEvent(SESSION_SET, { detail: stamp(u) }));
    setUserState(u);
  }, []);

  if (failed)
    return (
      <main className="mx-auto grid min-h-screen max-w-md place-items-center px-6 text-center">
        <div>
          <h1 className="text-xl font-extrabold">برنامه باز نشد</h1>
          <p className="mt-3 leading-8 text-muted">{failed}</p>
          <button type="button" className="btn btn-primary mt-6" onClick={() => window.location.reload()}>
            تلاش دوباره
          </button>
        </div>
      </main>
    );
  return <Ctx.Provider value={{ user, loading, setUser }}>{children}</Ctx.Provider>;
}

const SESSION_SET = "session-set";
const STORAGE_BLOCKED = "این نسخهٔ نمایشی اطلاعات را در حافظهٔ همین مرورگر نگه می‌دارد و مرورگر اجازهٔ دسترسی به آن را نداد. حالت مرور خصوصی را ببندید یا ذخیره‌سازی سایت را در تنظیمات مرورگر مجاز کنید و صفحه را دوباره باز کنید.";

export function useSession() {
  return useContext(Ctx);
}

// Which part of the app a person belongs in.
export type Area = "guest" | "onboarding" | "patient" | "consultant" | "doctor" | "admin";

export function areaOf(user: User | null): Area {
  if (!user) return "guest";
  if (user.role === "admin") return "admin";
  if (user.role === "consultant") return "consultant";
  if (user.role === "doctor") return "doctor";
  return user.profileCompletedAt ? "patient" : "onboarding";
}

export const AREA_HOME: Record<Area, string> = { guest: "/login", onboarding: "/onboarding", patient: "/home", consultant: "/consultant", doctor: "/doctor", admin: "/admin" };

/**
 * Keeps a page for the people it is meant for: visitors are sent to login, people without a
 * profile to onboarding, and everyone else to the home of their role.
 * Returns true once the page may render.
 */
export function useArea(...allowed: Area[]): boolean {
  const { user, loading } = useSession();
  const router = useRouter();
  const area = areaOf(user);
  const ok = !loading && allowed.includes(area);
  useEffect(() => {
    if (!loading && !allowed.includes(area)) router.replace(AREA_HOME[area]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, area]);
  return ok;
}
