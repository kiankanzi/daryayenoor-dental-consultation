import type { NextConfig } from "next";

// The pages and the server (src/app/api) are one Next.js app. Addresses end in "/", the pages'
// requests to the server included.
// NEXT_PUBLIC_BASE_PATH serves the app under a sub-path ("/clinic") when it is not at a site's root.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  // the MySQL driver is loaded from node_modules as it is, not bundled
  serverExternalPackages: ["mysql2"],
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
