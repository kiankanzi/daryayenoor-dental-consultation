"use client";

import { CalendarClock, Clock, House, UsersRound } from "lucide-react";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";

const NAV: NavItem[] = [
  ["/doctor", "خانه", House],
  ["/doctor/patients", "بیماران", UsersRound, ["/doctor/patient"]],
  ["/doctor/appointments", "نوبت‌ها", CalendarClock],
  ["/doctor/schedule", "ساعات کاری", Clock],
];

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("doctor");
  if (!ready) return null;
  return (
    <Shell nav={NAV} subtitle="پنل پزشک">
      {children}
    </Shell>
  );
}
