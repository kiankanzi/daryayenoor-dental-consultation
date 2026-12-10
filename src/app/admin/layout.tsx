"use client";

import { IdCard, LayoutDashboard, Settings, Tags, UsersRound } from "lucide-react";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";

const NAV: NavItem[] = [
  ["/admin", "نمای کلی", LayoutDashboard],
  ["/admin/patients", "بیماران", UsersRound, ["/admin/patient", "/admin/messages"]],
  ["/admin/users", "کارکنان", IdCard],
  ["/admin/prices", "تعرفه‌ها", Tags],
  ["/admin/settings", "تنظیمات", Settings],
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("admin");
  if (!ready) return null;
  return (
    <Shell nav={NAV} subtitle="مدیریت کلینیک">
      {children}
    </Shell>
  );
}
