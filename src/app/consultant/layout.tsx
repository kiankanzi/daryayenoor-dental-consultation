"use client";

import { CalendarClock, Inbox, UsersRound } from "lucide-react";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";

const NAV: NavItem[] = [
  ["/consultant", "صف انتظار", Inbox],
  ["/consultant/patients", "بیماران من", UsersRound, ["/consultant/patient"]],
  ["/consultant/appointments", "نوبت‌ها", CalendarClock],
];

export default function ConsultantLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("consultant");
  if (!ready) return null;
  return (
    <Shell nav={NAV} subtitle="پنل مشاور">
      {children}
    </Shell>
  );
}
