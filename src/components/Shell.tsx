"use client";

import type { ComponentType } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { BetaTag, CLINIC_SHORT, Logo } from "@/components/Brand";
import { useSession } from "@/components/SessionProvider";
import { displayName, logout } from "@/lib/api";
import { toFa } from "@/lib/format";

/** `also` lists other addresses that belong to the same section of the menu */
export type NavItem = readonly [href: string, label: string, icon: ComponentType<{ size?: number }>, also?: readonly string[]];

/** The frame around every signed-in page: a side menu on wide screens, a tab bar on phones. */
/** `badges` puts a count beside a menu entry, by its address: unread messages, for example. */
export default function Shell({ nav, subtitle, badges = {}, children }: { nav: readonly NavItem[]; subtitle: string; badges?: Record<string, number>; children: React.ReactNode }) {
  const { user, setUser } = useSession();
  const router = useRouter();
  const path = (usePathname() ?? "").replace(/\/$/, "") || "/";
  if (!user) return null;
  // the longest matching address wins, so a section stays highlighted on its inner pages
  const under = (href: string) => path === href || path.startsWith(href + "/");
  const active = (nav.find(([, , , also]) => also?.some(under)) ?? [...nav].sort((a, b) => b[0].length - a[0].length).find(([href]) => under(href)))?.[0];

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
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
        </div>
        <nav className="mt-8 space-y-1" aria-label="بخش‌های برنامه">
          {nav.map(([href, label, Icon]) => (
            <Link key={href} href={href} aria-current={active === href ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold transition-colors ${active === href ? "bg-brand-50 text-brand-700" : "text-muted hover:bg-brand-50/60 hover:text-ink"}`}>
              <Icon size={20} />
              {label}
              {badges[href] > 0 && (
                <span className="mr-auto rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white" data-badge>
                  {toFa(badges[href])}
                  <span className="sr-only"> مورد تازه</span>
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-line pt-4">
          <div className="flex items-center gap-3 px-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{user.firstName?.[0]}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{displayName(user)}</p>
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
        <div className="min-w-0">
          <p className="font-bold leading-6">{CLINIC_SHORT}</p>
          <p className="truncate text-xs text-muted">{subtitle}</p>
        </div>
        <BetaTag />
        <button type="button" onClick={signOut} aria-label="خروج" className="mr-auto grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-brand-50">
          <LogOut size={18} className="-scale-x-100" />
        </button>
      </header>

      <main key={path} className="page-in mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-6 sm:px-8 lg:ms-64 lg:pb-12 lg:pt-10 xl:px-12">
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-[4.25rem] border-t border-line bg-white/95 backdrop-blur lg:hidden" style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }} aria-label="بخش‌های برنامه">
        {nav.map(([href, label, Icon]) => (
          <Link key={href} href={href} aria-current={active === href ? "page" : undefined} className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${active === href ? "text-brand-600" : "text-faint"}`}>
            <span className={`absolute top-0 h-0.5 w-8 rounded-full bg-brand-600 transition-opacity duration-300 ${active === href ? "opacity-100" : "opacity-0"}`} />
            <span className="relative">
              <Icon size={21} />
              {badges[href] > 0 && (
                <span className="absolute -left-2.5 -top-1.5 min-w-[1.1rem] rounded-full bg-brand-600 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white ring-2 ring-white" data-badge>
                  {toFa(badges[href])}
                  <span className="sr-only"> مورد تازه</span>
                </span>
              )}
            </span>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
