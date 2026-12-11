"use client";

import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { ApiError } from "@/lib/api";

// Short messages at the bottom of the screen, for the result of an action that has no form of its own.

type Tone = "error" | "ok";
interface Item {
  id: number;
  message: string;
  tone: Tone;
}

const EVENT = "app-toast";

export function toast(message: string, tone: Tone = "error") {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, tone } }));
}

export const errorText = (e: unknown, fallback = "انجام نشد. دوباره تلاش کنید.") => (e instanceof ApiError ? e.message : fallback);

/**
 * Run an action; when it is refused, say why. `after` runs either way, so the screen is brought
 * back in line with what is stored. Resolves to whether the action went through.
 */
export async function attempt(action: () => Promise<unknown>, after?: () => void): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (e) {
    toast(errorText(e));
    return false;
  } finally {
    after?.();
  }
}

export function Toaster() {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    let next = 1;
    const show = (e: Event) => {
      const { message, tone } = (e as CustomEvent<{ message: string; tone: Tone }>).detail;
      const id = next++;
      setItems((list) => [...list.slice(-2), { id, message, tone }]);
      window.setTimeout(() => setItems((list) => list.filter((i) => i.id !== id)), 6000);
    };
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-8" aria-live="assertive">
      {items.map((i) => (
        <p key={i.id} role={i.tone === "error" ? "alert" : "status"} className="rise pointer-events-auto flex max-w-md items-start gap-2.5 rounded-2xl bg-ink px-4 py-3 text-sm leading-7 text-white shadow-(--shadow-lift)">
          {i.tone === "error" ? <CircleAlert size={18} className="mt-1 shrink-0 text-amber-300" /> : <CircleCheck size={18} className="mt-1 shrink-0 text-emerald-300" />}
          {i.message}
        </p>
      ))}
    </div>
  );
}
