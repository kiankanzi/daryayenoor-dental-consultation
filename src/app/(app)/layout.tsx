"use client";

import { FolderOpen, House, Images, MessageCircle, UserRound } from "lucide-react";
import { useUnread } from "@/components/chat/useUnread";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";

const NAV: NavItem[] = [
  ["/home", "خانه", House],
  ["/chart", "نمودار", ToothIcon],
  ["/cases", "پرونده‌ها", FolderOpen],
  ["/messages", "پیام‌ها", MessageCircle],
  ["/documents", "مدارک", Images],
  ["/account", "حساب", UserRound],
];

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("patient");
  const unread = useUnread();
  if (!ready) return null;
  return (
    <Shell nav={NAV} subtitle="مشاورهٔ آنلاین دندانپزشکی" badges={{ "/messages": unread }}>
      {children}
    </Shell>
  );
}
