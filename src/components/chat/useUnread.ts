"use client";

import { useEffect, useState } from "react";
import { DATA_CHANGED, countUnread } from "@/lib/api";

/** Fired in this window whenever a message is sent or a conversation is read. */
export const CHAT_CHANGED = "chat-changed";
export const announceChatChange = () => window.dispatchEvent(new Event(CHAT_CHANGED));

/**
 * Run `load` now, every few seconds while the page is visible, and whenever something changes:
 * here, in another tab, or (with the clinic's server) on anyone's device.
 */
export function usePolling(load: () => void, seconds: number) {
  useEffect(() => {
    load();
    const tick = () => document.visibilityState === "visible" && load();
    const timer = window.setInterval(tick, seconds * 1000);
    window.addEventListener(CHAT_CHANGED, load);
    window.addEventListener("storage", load);
    window.addEventListener(DATA_CHANGED, load);
    window.addEventListener("focus", load);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CHAT_CHANGED, load);
      window.removeEventListener("storage", load);
      window.removeEventListener(DATA_CHANGED, load);
      window.removeEventListener("focus", load);
    };
  }, [load, seconds]);
}

/**
 * Run `load` now, and again whenever the clinic's data changes: on this device, in another tab,
 * or (with the clinic's server) on anyone else's device. For lists that should follow along
 * without a timer of their own.
 */
export function useLive(load: () => unknown) {
  useEffect(() => {
    load();
    // a refresh that fails changes nothing on the screen; the next one tries again
    const again = () => void Promise.resolve(load()).catch(() => {});
    window.addEventListener(DATA_CHANGED, again);
    window.addEventListener("storage", again);
    return () => {
      window.removeEventListener(DATA_CHANGED, again);
      window.removeEventListener("storage", again);
    };
  }, [load]);
}

/** How many messages are waiting for the signed-in person, kept up to date. */
export function useUnread(): number {
  const [count, setCount] = useState(0);
  const [load] = useState(() => () => {
    countUnread()
      .then(setCount)
      .catch(() => {});
  });
  usePolling(load, 5);
  return count;
}
