"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FolderOpen, House, Images, LogOut, UserRound } from "lucide-react";
import { BetaTag, CLINIC_SHORT, Logo } from "@/components/Brand";
import { useSession, useStage } from "@/components/SessionProvider";
import { ToothIcon } from "@/components/ui";
import { logout } from "@/lib/api";

const NAV = [
  ["/home", "خانه", House],
  ["/chart", "نمودار دندان", ToothIcon],
  ["/cases", "پرونده‌ها", FolderOpen],
  ["/documents", "مدارک", Images],
  ["/account", "حساب", UserRound],
] as const;

// Signed-in patient area: a side menu on wide screens, a tab bar on phones.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const ready = useStage("ready");
  const { user, setUser } = useSession();
  const router = useRouter();
  const path = (usePathname() ?? "").replace(/\/$/, "") || "/";

  if (!ready || !user) return null;

  async function signOut() {
    await logout();
    setUser(null);
    router.replace("/login");
  }

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 start-0 z-20 hidden w-64 flex-col border-e border-line bg-white px-4 py-6 lg:flex">
        <div className="flex items-center gap-3 px-2">
          <Logo size={40} />
          <div>
            <p className="font-bold leading-6">{CLINIC_SHORT}</p>
            <p className="text-xs text-muted">مشاورهٔ آنلاین دندانپزشکی</p>
          </div>
        </div>
        <nav className="mt-8 space-y-1" aria-label="بخش‌های برنامه">
          {NAV.map(([href, label, Icon]) => {
            const active = path === href;
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold transition-colors ${active ? "bg-brand-50 text-brand-700" : "text-muted hover:bg-brand-50/60 hover:text-ink"}`}>
                <Icon size={20} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-line pt-4">
          <div className="flex items-center gap-3 px-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{user.firstName?.[0]}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {user.firstName} {user.lastName}
              </p>
              <BetaTag />
            </div>
          </div>
          <button type="button" onClick={signOut} className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted transition-colors hover:bg-brand-50/60 hover:text-ink">
            <LogOut size={18} className="-scale-x-100" />
            خروج
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo size={36} />
        <p className="font-bold">{CLINIC_SHORT}</p>
        <BetaTag />
      </header>

      <main key={path} className="page-in mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-6 sm:px-8 lg:ms-64 lg:pb-12 lg:pt-10 xl:px-12">
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-[4.25rem] grid-cols-5 border-t border-line bg-white/95 backdrop-blur lg:hidden" aria-label="بخش‌های برنامه">
        {NAV.map(([href, label, Icon]) => {
          const active = path === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${active ? "text-brand-600" : "text-faint"}`}>
              <span className={`absolute top-0 h-0.5 w-8 rounded-full bg-brand-600 transition-opacity duration-300 ${active ? "opacity-100" : "opacity-0"}`} />
              <Icon size={21} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
