import type { Metadata, Viewport } from "next";
import "vazirmatn/Vazirmatn-Variable-font-face.css";
import "./globals.css";
import { SessionProvider } from "@/components/SessionProvider";
import { Toaster } from "@/components/Toast";
import { LoadingBar } from "@/components/Loading";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  icons: { icon: `${BASE}/icon-192.png`, apple: `${BASE}/apple-touch-icon.png` },
  appleWebApp: { capable: true, title: "دریای نور", statusBarStyle: "default" },
  title: "مشاورهٔ آنلاین | کلینیک دندانپزشکی دریای نور",
  description: "مشاورهٔ آنلاین دندانپزشکی کلینیک دریای نور: ثبت مشکل، گفت‌وگو با اکانت منیجر و دندانپزشک، و دریافت طرح درمان.",
};

export const viewport: Viewport = {
  themeColor: "#6b4fbb",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className="h-full antialiased">
      <body className="min-h-full">
        <LoadingBar />
        <SessionProvider>{children}</SessionProvider>
        <Toaster />
      </body>
    </html>
  );
}
