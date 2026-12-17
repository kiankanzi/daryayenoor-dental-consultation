"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toFa } from "@/lib/format";

// A short guided walk through a page: each step lights up one part of it, scrolls it into view
// and says what it is for. Steps without a target are said in the middle of the screen.

export interface TourStep {
  /** CSS selectors, tried in order; the first match that is on screen is shown. None: a message in the middle. */
  target?: string | string[];
  title: string;
  text: string;
}

const GAP = 12;
const PAD = 8;

/** The first element matching the selector that is actually laid out (the menu exists twice: beside and below). */
function find(target: string | string[] | undefined): HTMLElement | null {
  for (const selector of [target ?? []].flat()) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) if (el.getClientRects().length > 0) return el;
  }
  return null;
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether the element stays put when the page scrolls (the menu, the header, the tab bar). */
function pinned(el: HTMLElement): boolean {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const p = getComputedStyle(n).position;
    if (p === "fixed" || p === "sticky") return true;
  }
  return false;
}

/** Room kept at the top of the screen for the phone's header bar. */
const TOP = 84;

export default function Tour({ steps, onClose, label = "راهنمای پنل" }: { steps: TourStep[]; onClose: (finished: boolean) => void; label?: string }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  // bring the step's part of the page into view, then keep its outline on it while things move
  useEffect(() => {
    const el = find(step.target);
    if (!el) {
      setRect(null);
      return;
    }
    // the part is brought near the top of the screen, which leaves room for the card under it
    const r = el.getBoundingClientRect();
    if (!pinned(el) && (r.top < TOP || r.bottom > window.innerHeight - 96)) window.scrollTo({ top: window.scrollY + r.top - TOP, behavior: calm() ? "auto" : "smooth" });
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setRect(el.getBoundingClientRect()));
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    window.addEventListener("scroll", measure, { passive: true, capture: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener("scroll", measure, { capture: true });
      window.removeEventListener("resize", measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // the card sits below the lit part, or above it, or at the bottom of the screen when neither fits
  useLayoutEffect(() => {
    const box = card.current;
    if (!box) return;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!rect) {
      setPlace({ top: Math.max(16, (vh - h) / 2), left: (vw - w) / 2 });
      return;
    }
    const left = Math.min(Math.max(16, rect.left + rect.width / 2 - w / 2), vw - w - 16);
    const below = rect.bottom + PAD + GAP;
    const above = rect.top - PAD - GAP - h;
    const top = below + h <= vh - 16 ? below : above >= 16 ? above : vh - h - 16;
    setPlace({ top, left });
  }, [rect, index]);

  // the card takes the focus at each step, so a screen reader reads it and the keys work at once
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
  }, [index]);

  const next = useCallback(() => (last ? onClose(true) : setIndex((i) => i + 1)), [last, onClose]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false);
      // in a right-to-left page the next step is to the left
      else if (e.key === "ArrowLeft") next();
      else if (e.key === "ArrowRight") back();
      else if (e.key === "Tab" && card.current) {
        // the focus stays in the card while the walkthrough is open
        const items = [...card.current.querySelectorAll<HTMLElement>("button")];
        const at = items.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, onClose]);

  return createPortal(
    <div className="tour fixed inset-0 z-[70]" data-tour-step={index}>
      {/* the page stays visible but cannot be used until the walkthrough ends */}
      <div className="absolute inset-0" aria-hidden="true" />
      {rect ? (
        <div className="tour-light pointer-events-none fixed rounded-[1.25rem]" style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }} aria-hidden="true" />
      ) : (
        <div className="tour-dim pointer-events-none fixed inset-0" aria-hidden="true" />
      )}
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        tabIndex={-1}
        className="tour-card fixed w-[min(23rem,calc(100vw-2rem))] rounded-3xl bg-white p-5 shadow-(--shadow-lift) outline-none sm:p-6"
        style={place ? { top: place.top, left: place.left } : { visibility: "hidden" }}
      >
        <p className="text-xs font-semibold text-brand-600">
          {toFa(index + 1)} از {toFa(steps.length)}
        </p>
        <h2 id="tour-title" className="mt-1 text-lg font-extrabold leading-8">
          {step.title}
        </h2>
        <p id="tour-text" className="mt-1.5 text-sm leading-7 text-muted">
          {step.text}
        </p>
        <div className="mt-4 flex items-center gap-1" aria-hidden="true">
          {steps.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${i === index ? "w-5 bg-brand-500" : "w-1.5 bg-line-strong"}`} />
          ))}
        </div>
        <div className="mt-5 flex items-center gap-2">
          <button type="button" className="btn btn-primary" onClick={next} data-tour-next>
            {last ? "شروع" : "بعدی"}
          </button>
          {index > 0 && (
            <button type="button" className="btn btn-line" onClick={back}>
              قبلی
            </button>
          )}
          {!last && (
            <button type="button" className="btn btn-quiet mr-auto !px-3 text-sm" onClick={() => onClose(false)} data-tour-skip>
              رد شدن
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
