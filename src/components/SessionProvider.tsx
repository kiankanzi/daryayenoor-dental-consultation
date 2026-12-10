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

export type Stage = "guest" | "onboarding" | "ready";

export function stageOf(user: User | null): Stage {
  if (!user) return "guest";
  return user.profileCompletedAt ? "ready" : "onboarding";
}

const HOME: Record<Stage, string> = { guest: "/login", onboarding: "/onboarding", ready: "/home" };

/**
 * Keeps a page for people at the right step: visitors are sent to login, people without a
 * profile to onboarding, and everyone else to their home page. Returns true once the page may render.
 */
export function useStage(...allowed: Stage[]): boolean {
  const { user, loading } = useSession();
  const router = useRouter();
  const stage = stageOf(user);
  const ok = !loading && allowed.includes(stage);
  useEffect(() => {
    if (!loading && !allowed.includes(stage)) router.replace(HOME[stage]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, stage]);
  return ok;
}
