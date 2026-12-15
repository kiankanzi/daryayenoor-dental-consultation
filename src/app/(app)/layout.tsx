"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { History, House, Images, MessageCircle, UserRound } from "lucide-react";
import { useUnread } from "@/components/chat/useUnread";
import Shell, { type NavItem } from "@/components/Shell";
import { useArea, useSession } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";
import { LOCKED_NOTICE } from "@/lib/case-meta";
import { Loading } from "@/components/Loading";

const NAV: NavItem[] = [
  ["/home", "خانه", House],
  ["/chart", "نمودار", ToothIcon],
  ["/cases", "تاریخچه", History],
  ["/messages", "پیام‌ها", MessageCircle],
  ["/documents", "مدارک", Images],
  ["/account", "حساب", UserRound],
];

/** What a patient can open before their account manager has spoken to them: the home page, the chat and their profile. */
const ALWAYS_OPEN = ["/home", "/messages", "/account"];
const LOCKED = NAV.map(([href]) => href).filter((href) => !ALWAYS_OPEN.includes(href));

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  const ready = useArea("patient");
  const { user } = useSession();
  const unread = useUnread();
  const router = useRouter();
  const path = (usePathname() ?? "").replace(/\/$/, "") || "/";
  const locked = !!user && !user.contactedAt;
  const shut = locked && LOCKED.some((href) => path === href || path.startsWith(href + "/"));
  useEffect(() => {
    if (ready && shut) router.replace("/home");
  }, [ready, shut, router]);
  if (!ready || shut) return <Loading full />;
  return (
    <Shell nav={NAV} subtitle="مشاورهٔ آنلاین دندانپزشکی" badges={{ "/messages": unread }} locked={locked ? { hrefs: LOCKED, notice: LOCKED_NOTICE } : undefined}>
      {children}
    </Shell>
  );
}
