"use client";

import { useEffect, useState } from "react";
import { countUnread } from "@/lib/api";

/** Fired in this window whenever a message is sent or a conversation is read. */
export const CHAT_CHANGED = "chat-changed";
export const announceChatChange = () => window.dispatchEvent(new Event(CHAT_CHANGED));

/** Run `load` now, every few seconds while the page is visible, and whenever something changes. */
export function usePolling(load: () => void, seconds: number) {
  useEffect(() => {
    load();
    const tick = () => document.visibilityState === "visible" && load();
    const timer = window.setInterval(tick, seconds * 1000);
    window.addEventListener(CHAT_CHANGED, load);
    window.addEventListener("storage", load);
    window.addEventListener("focus", load);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CHAT_CHANGED, load);
      window.removeEventListener("storage", load);
      window.removeEventListener("focus", load);
    };
  }, [load, seconds]);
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
