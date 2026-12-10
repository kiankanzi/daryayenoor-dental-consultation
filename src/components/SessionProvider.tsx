"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser, type User } from "@/lib/api";

interface Session {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
}

const Ctx = createContext<Session>({ user: null, loading: true, setUser: () => {} });

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    getCurrentUser().then((u) => {
      setUserState(u);
      setLoading(false);
    });
  }, []);
  const setUser = useCallback((u: User | null) => setUserState(u), []);
  return <Ctx.Provider value={{ user, loading, setUser }}>{children}</Ctx.Provider>;
}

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
