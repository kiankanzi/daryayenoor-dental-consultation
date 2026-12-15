"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Lock, LogOut, X } from "lucide-react";
import { BetaTag, CLINIC_SHORT, Logo } from "@/components/Brand";
import { useSession } from "@/components/SessionProvider";
import { usePolling } from "@/components/chat/useUnread";
import { toast } from "@/components/Toast";
import { countUnreadNotices, displayName, listNotices, logout, markNoticesRead, type Notice } from "@/lib/api";
import { formatAgo, toFa } from "@/lib/format";
import { Loading } from "@/components/Loading";

/** `also` lists other addresses that belong to the same section of the menu */
export type NavItem = readonly [href: string, label: string, icon: ComponentType<{ size?: number }>, also?: readonly string[]];

/** The frame around every signed-in page: a side menu on wide screens, a tab bar on phones. */
/** `badges` puts a count beside a menu entry, by its address: unread messages, for example. */
/** `locked` greys out the entries that are not open to the person yet and says why. */
export default function Shell({ nav, subtitle, badges = {}, locked, children }: { nav: readonly NavItem[]; subtitle: string; badges?: Record<string, number>; locked?: { hrefs: readonly string[]; notice: string }; children: React.ReactNode }) {
  const { user, setUser } = useSession();
  const router = useRouter();
  const path = (usePathname() ?? "").replace(/\/$/, "") || "/";
  const [news, setNews] = useState(0);
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const count = useCallback(() => {
    countUnreadNotices()
      .then(setNews)
      .catch(() => {});
  }, []);
  usePolling(count, 5);
  useEffect(() => setNotices(null), [path]);
  if (!user) return <Loading full />;

  async function toggleNotices() {
    if (notices) return setNotices(null);
    try {
      // the list keeps its "new" marks while it is open; the count is cleared right away
      setNotices(await listNotices());
      await markNoticesRead();
      setNews(0);
    } catch {
      setNotices(null);
    }
  }
  const bell = (
    <button type="button" onClick={toggleNotices} aria-expanded={!!notices} aria-label={news > 0 ? `اعلان‌ها، ${toFa(news)} اعلان تازه` : "اعلان‌ها"} data-bell className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-brand-50 hover:text-brand-600">
      <Bell size={19} />
      {news > 0 && (
        <span className="pop absolute -left-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-brand-600 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white ring-2 ring-white" data-bell-count>
          {toFa(news)}
        </span>
      )}
    </button>
  );
  // the longest matching address wins, so a section stays highlighted on its inner pages
  const under = (href: string) => path === href || path.startsWith(href + "/");
  const active = (nav.find(([, , , also]) => also?.some(under)) ?? [...nav].sort((a, b) => b[0].length - a[0].length).find(([href]) => under(href)))?.[0];

  const isLocked = (href: string) => !!locked?.hrefs.includes(href);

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
          <span className="mr-auto">{bell}</span>
        </div>
        <nav className="mt-8 space-y-1" aria-label="بخش‌های برنامه">
          {nav.map(([href, label, Icon]) =>
            isLocked(href) ? (
              <button key={href} type="button" aria-disabled="true" onClick={() => toast(locked!.notice, "ok")} data-locked className="flex w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 font-semibold text-faint/70">
                <Icon size={20} />
                {label}
                <Lock size={14} className="mr-auto" aria-hidden="true" />
                <span className="sr-only">، هنوز در دسترس نیست</span>
              </button>
            ) : (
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
            ),
          )}
        </nav>
        {locked && (
          <p className="mt-4 flex gap-2.5 rounded-xl bg-brand-50 px-3 py-3 text-xs leading-6 text-brand-700" data-locked-notice>
            <Lock size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            {locked.notice}
          </p>
        )}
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
        <span className="mr-auto">{bell}</span>
        <button type="button" onClick={signOut} aria-label="خروج" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-brand-50">
          <LogOut size={18} className="-scale-x-100" />
        </button>
      </header>

      {notices && <NoticePanel notices={notices} onClose={() => setNotices(null)} />}

      <main key={path} className="page-in mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-6 sm:px-8 lg:ms-64 lg:pb-12 lg:pt-10 xl:px-12">
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-[4.25rem] border-t border-line bg-white/95 backdrop-blur lg:hidden" style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }} aria-label="بخش‌های برنامه">
        {nav.map(([href, label, Icon]) =>
          isLocked(href) ? (
            <button key={href} type="button" aria-disabled="true" onClick={() => toast(locked!.notice, "ok")} data-locked className="relative flex cursor-not-allowed flex-col items-center justify-center gap-1 text-[11px] font-semibold text-faint/50">
              <span className="relative">
                <Icon size={21} />
                <Lock size={11} className="absolute -left-2 -top-1 text-faint" aria-hidden="true" />
              </span>
              {label}
              <span className="sr-only">، هنوز در دسترس نیست</span>
            </button>
          ) : (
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
          ),
        )}
      </nav>
    </div>
  );
}

function NoticePanel({ notices, onClose }: { notices: Notice[]; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <>
      <button type="button" aria-label="بستن اعلان‌ها" className="fade fixed inset-0 z-30 cursor-default bg-ink/10" onClick={onClose} />
      <section role="dialog" aria-label="اعلان‌ها" className="fade fixed inset-x-3 top-16 z-30 flex max-h-[min(32rem,calc(100dvh-10rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-(--shadow-lift) lg:inset-x-auto lg:start-[17rem] lg:top-5 lg:w-96">
        <header className="flex items-center gap-3 border-b border-line px-4 py-3">
          <h2 className="font-extrabold">اعلان‌ها</h2>
          <button type="button" onClick={onClose} aria-label="بستن" className="mr-auto grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-brand-50">
            <X size={17} />
          </button>
        </header>
        {notices.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm leading-7 text-muted">اعلانی ندارید. رزرو و تغییر نوبت، ارجاع، طرح درمان و پرداخت‌ها اینجا به شما خبر داده می‌شود.</p>
        ) : (
          <ul className="divide-y divide-line overflow-y-auto">
            {notices.map((n) => {
              const body = (
                <>
                  <span className={`mt-2.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-brand-600"}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className={`block text-sm leading-7 ${n.readAt ? "" : "font-semibold"}`}>
                      {!n.readAt && <span className="sr-only">تازه: </span>}
                      {n.text}
                    </span>
                    <span className="block text-xs text-muted">{formatAgo(n.at)}</span>
                  </span>
                </>
              );
              return (
                <li key={n.id}>
                  {n.href ? (
                    <Link href={n.href} onClick={onClose} className="flex gap-3 px-4 py-3 transition-colors hover:bg-brand-50/60">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex gap-3 px-4 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
