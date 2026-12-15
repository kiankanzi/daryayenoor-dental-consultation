"use client";

import { CalendarClock, Clock, House, MessageCircle, UsersRound } from "lucide-react";
import { useUnread } from "@/components/chat/useUnread";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";
import { Loading } from "@/components/Loading";

const NAV: NavItem[] = [
  ["/doctor", "خانه", House],
  ["/doctor/patients", "بیماران", UsersRound, ["/doctor/patient"]],
  ["/doctor/messages", "پیام‌ها", MessageCircle],
  ["/doctor/appointments", "نوبت‌ها", CalendarClock],
  ["/doctor/schedule", "ساعات کاری", Clock],
];

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("doctor");
  const unread = useUnread();
  if (!ready) return <Loading full />;
  return (
    <Shell nav={NAV} subtitle="پنل پزشک" badges={{ "/doctor/messages": unread }}>
      {children}
    </Shell>
  );
}
