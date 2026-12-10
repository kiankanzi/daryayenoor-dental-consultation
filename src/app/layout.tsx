import type { Metadata, Viewport } from "next";
import "vazirmatn/Vazirmatn-Variable-font-face.css";
import "./globals.css";
import { SessionProvider } from "@/components/SessionProvider";

export const metadata: Metadata = {
  title: "مشاورهٔ آنلاین | کلینیک دندانپزشکی دریای نور",
  description: "مشاورهٔ آنلاین دندانپزشکی کلینیک دریای نور: ثبت مشکل، گفت‌وگو با مشاور و دندانپزشک، و دریافت طرح درمان.",
};

export const viewport: Viewport = {
  themeColor: "#702080",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className="h-full antialiased">
      <body className="min-h-full">
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
