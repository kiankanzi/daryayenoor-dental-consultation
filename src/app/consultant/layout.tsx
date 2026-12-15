"use client";

import { CalendarClock, Inbox, MessageCircle, UsersRound } from "lucide-react";
import { useUnread } from "@/components/chat/useUnread";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea } from "@/components/SessionProvider";
import { Loading } from "@/components/Loading";

const NAV: NavItem[] = [
  ["/consultant", "صف انتظار", Inbox],
  ["/consultant/patients", "بیماران من", UsersRound, ["/consultant/patient"]],
  ["/consultant/messages", "پیام‌ها", MessageCircle],
  ["/consultant/appointments", "نوبت‌ها", CalendarClock],
];

export default function ConsultantLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("consultant");
  const unread = useUnread();
  if (!ready) return <Loading full />;
  return (
    <Shell nav={NAV} subtitle="پنل اکانت منیجر" badges={{ "/consultant/messages": unread }}>
      {children}
    </Shell>
  );
}
