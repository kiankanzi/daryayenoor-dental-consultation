"use client";

import { FolderOpen, House, Images, UserRound } from "lucide-react";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";

const NAV: NavItem[] = [
  ["/home", "خانه", House],
  ["/chart", "نمودار دندان", ToothIcon],
  ["/cases", "پرونده‌ها", FolderOpen],
  ["/documents", "مدارک", Images],
  ["/account", "حساب", UserRound],
];

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("patient");
  if (!ready) return null;
  return (
    <Shell nav={NAV} subtitle="مشاورهٔ آنلاین دندانپزشکی">
      {children}
    </Shell>
  );
}
