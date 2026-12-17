"use client";

import { IdCard, LayoutDashboard, Settings, Star, Tags, UsersRound } from "lucide-react";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";
import { Loading } from "@/components/Loading";

const NAV: NavItem[] = [
  ["/admin", "نمای کلی", LayoutDashboard],
  ["/admin/patients", "بیماران", UsersRound, ["/admin/patient", "/admin/messages"]],
  ["/admin/users", "کارکنان", IdCard],
  ["/admin/prices", "تعرفه‌ها", Tags],
  ["/admin/surveys", "نظرسنجی", Star],
  ["/admin/settings", "تنظیمات", Settings, ["/admin/sms"]],
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("admin");
  if (!ready) return <Loading full />;
  return (
    <Shell nav={NAV} subtitle="مدیریت کلینیک">
      {children}
    </Shell>
  );
}
