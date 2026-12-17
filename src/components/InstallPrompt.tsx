"use client";

import { useEffect, useRef, useState } from "react";
import { EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import { Logo } from "@/components/Brand";
import { useSession } from "@/components/SessionProvider";

// Asks people on a phone to add the app to their home screen, where it opens full-screen like an
// installed app. On Android the browser can install it with one tap; on iPhone and iPad it can only
// be added from the Share menu, so the steps are shown.

const KEY = "daryayenoor-install";
const WEEK = 7 * 86_400_000;
const DELAY = 2500;

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Kind = "ios" | "android" | "menu";

const installed = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const onPhone = () => window.matchMedia("(pointer: coarse)").matches && window.matchMedia("(max-width: 1024px)").matches;
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function remembered(): { never?: boolean; later?: number } {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}
function remember(value: { never?: boolean; later?: number }) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // the prompt simply comes back next time
  }
}

export default function InstallPrompt() {
  const [kind, setKind] = useState<Kind | null>(null);
  const [open, setOpen] = useState(false);
  const deferred = useRef<InstallEvent | null>(null);
  // a patient's first visit starts with the walkthrough of their panel; the tip waits until it is over
  const { user } = useSession();
  const touring = user?.role === "patient" && !user.tourSeenAt;

  useEffect(() => {
    if (touring || !onPhone() || installed()) return;
    const saved = remembered();
    if (saved.never || (saved.later && Date.now() - saved.later < WEEK)) return;
    let timer: number | undefined;
    const show = (k: Kind) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setKind(k);
        setOpen(true);
      }, DELAY);
    };
    // Android: the browser offers to install; without that offer, the browser's own menu does it
    const offered = (e: Event) => {
      e.preventDefault();
      deferred.current = e as InstallEvent;
      show("android");
    };
    const done = () => {
      remember({ never: true });
      setOpen(false);
    };
    window.addEventListener("beforeinstallprompt", offered);
    window.addEventListener("appinstalled", done);
    if (isIos()) show("ios");
    else timer = window.setTimeout(() => !deferred.current && show("menu"), DELAY + 1500);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", offered);
      window.removeEventListener("appinstalled", done);
    };
  }, [touring]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && later();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  function later() {
    remember({ later: Date.now() });
    setOpen(false);
  }
  function never() {
    remember({ never: true });
    setOpen(false);
  }
  async function install() {
    const e = deferred.current;
    if (!e) return;
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === "accepted") never();
    else later();
  }

  if (!kind) return null;
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="install-title"
      data-install-prompt={kind}
      data-open={open || undefined}
      aria-hidden={!open}
      inert={!open}
      className="install-sheet fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 rounded-2xl border border-line bg-white p-4 shadow-(--shadow-lift) lg:hidden"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-canvas shadow-[inset_0_0_0_1px_rgb(224_193_137/0.6)]">
          <Logo size={34} title={null} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="install-title" className="font-extrabold leading-7">
            دریای نور را به صفحهٔ اصلی گوشی اضافه کنید
          </h2>
          <p className="text-sm leading-6 text-muted">با یک لمس، تمام‌صفحه و مثل یک برنامه باز می‌شود.</p>
        </div>
        <button type="button" onClick={later} aria-label="بستن" className="-m-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-50">
          <X size={17} />
        </button>
      </div>

      {kind === "ios" && (
        <ol className="mt-3 space-y-2 rounded-xl bg-canvas px-3 py-3 text-sm leading-6" data-install-steps>
          <li className="flex items-center gap-2.5">
            <Step n="۱" />
            <span>
              دکمهٔ اشتراک‌گذاری <Share size={16} className="mx-0.5 inline-block align-[-3px] text-[#0a84ff]" aria-label="Share" /> را بزنید؛ در سافاری پایین صفحه است.
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <Step n="۲" />
            <span>
              گزینهٔ <b>Add to Home Screen</b> (افزودن به صفحهٔ اصلی) <SquarePlus size={16} className="mx-0.5 inline-block align-[-3px]" aria-hidden="true" /> را انتخاب کنید.
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <Step n="۳" />
            <span>
              بالای صفحه <b>Add</b> (افزودن) را بزنید.
            </span>
          </li>
        </ol>
      )}
      {kind === "menu" && (
        <p className="mt-3 rounded-xl bg-canvas px-3 py-3 text-sm leading-6" data-install-steps>
          از منوی مرورگر <EllipsisVertical size={16} className="inline-block align-[-3px]" aria-label="منو" /> گزینهٔ <b>Install app</b> یا <b>Add to Home screen</b> (نصب برنامه یا افزودن به صفحهٔ اصلی) را بزنید.
        </p>
      )}

      <div className="mt-3 flex items-center gap-2">
        {kind === "android" ? (
          <button type="button" className="btn btn-primary flex-1 !py-2.5" onClick={install}>
            نصب
          </button>
        ) : (
          <button type="button" className="btn btn-primary flex-1 !py-2.5" onClick={later}>
            متوجه شدم
          </button>
        )}
        <button type="button" className="btn btn-quiet !py-2.5 text-sm" onClick={never}>
          دیگر نشان نده
        </button>
      </div>
    </section>
  );
}

function Step({ n }: { n: string }) {
  return (
    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-100 text-[11px] font-extrabold text-brand-700">{n}</span>
  );
}
