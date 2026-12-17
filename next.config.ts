import type { NextConfig } from "next";

// The pages and the server (src/app/api) are one Next.js app. Addresses end in "/", the pages'
// requests to the server included.
// NEXT_PUBLIC_BASE_PATH serves the app under a sub-path ("/clinic") when it is not at a site's root.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// The build for a PHP host (`npm run build:php`) makes the pages as plain files (a static export)
// and leaves the Node server out: its addresses (src/app/api/*/route.node.ts) are answered there by
// the PHP server in php/api. Every other build, Vercel's included, has both.
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  // where the finished pages go; Next.js still works in .next, so scripts/build-php.js keeps the
  // Node server's build out of its way
  ...(staticExport ? { output: "export" as const, distDir: ".next-static" } : {}),
  pageExtensions: staticExport ? ["tsx", "ts"] : ["tsx", "ts", "node.ts"],
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  // the MySQL driver is loaded from node_modules as it is, not bundled
  ...(staticExport ? {} : { serverExternalPackages: ["mysql2"] }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
