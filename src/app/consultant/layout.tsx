"use client";

import { CalendarClock, Inbox, UsersRound } from "lucide-react";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea, useSession } from "@/components/SessionProvider";

const NAV: NavItem[] = [
  ["/consultant", "صف انتظار", Inbox],
  ["/consultant/patients", "بیماران من", UsersRound, ["/consultant/patient"]],
  ["/consultant/appointments", "نوبت‌ها", CalendarClock],
];

export default function ConsultantLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("consultant");
  const { user } = useSession();
  if (!ready) return null;
  return (
    <Shell nav={NAV} subtitle={user?.role === "admin" ? "مدیر کلینیک" : "پنل مشاور"}>
      {children}
    </Shell>
  );
}
