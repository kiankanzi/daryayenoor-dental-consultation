import type { MetadataRoute } from "next";

// Lets the app be added to a phone's home screen and opened full-screen, like an installed app.
export const dynamic = "force-static";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "مشاورهٔ آنلاین کلینیک دندانپزشکی دریای نور",
    short_name: "دریای نور",
    description: "مشاورهٔ آنلاین دندانپزشکی: ثبت مشکل، گفت‌وگو با اکانت منیجر و دندانپزشک، و دریافت طرح درمان.",
    lang: "fa",
    dir: "rtl",
    start_url: `${BASE}/`,
    scope: `${BASE}/`,
    display: "standalone",
    background_color: "#F8F7F9",
    theme_color: "#FFFFFF",
    icons: [
      { src: `${BASE}/logo.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: `${BASE}/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${BASE}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${BASE}/icon-maskable-192.png`, sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: `${BASE}/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
