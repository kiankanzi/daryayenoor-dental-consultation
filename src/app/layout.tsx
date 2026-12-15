import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SessionProvider } from "@/components/SessionProvider";
import { Toaster } from "@/components/Toast";
import { LoadingBar } from "@/components/Loading";
import { EARLY_SCRIPT } from "@/lib/remote";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// Vazirmatn, cut down to the letters Persian and English text use and to the weights the app uses
// (400–800): 49 KB instead of 111 KB. How it was made is in src/app/fonts/README.md.
const vazirmatn = localFont({
  src: "./fonts/vazirmatn-subset.woff2",
  weight: "400 800",
  display: "swap",
  variable: "--font-vazirmatn",
  fallback: ["system-ui", "Tahoma", "sans-serif"],
});

export const metadata: Metadata = {
  icons: {
    icon: [
      { url: `${BASE}/logo.svg`, type: "image/svg+xml" },
      { url: `${BASE}/favicon-32.png`, sizes: "32x32", type: "image/png" },
    ],
    apple: `${BASE}/apple-touch-icon.png`,
  },
  appleWebApp: { capable: true, title: "دریای نور", statusBarStyle: "default" },
  title: "مشاورهٔ آنلاین | کلینیک دندانپزشکی دریای نور",
  description: "مشاورهٔ آنلاین دندانپزشکی کلینیک دریای نور: ثبت مشکل، گفت‌وگو با اکانت منیجر و دندانپزشک، و دریافت طرح درمان.",
};

export const viewport: Viewport = {
  themeColor: "#FBF8F3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={`${vazirmatn.variable} h-full antialiased`}>
      <head>
        {/* the first two questions every page asks go out now, while the page's code is still loading */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <LoadingBar />
        <SessionProvider>{children}</SessionProvider>
        <Toaster />
      </body>
    </html>
  );
}
