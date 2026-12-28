import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // RPA (src/lib/rpa): o Playwright abre um Chromium e não pode ser empacotado pelo bundler
  serverExternalPackages: ["playwright", "playwright-core"],
  experimental: {
    agentUpgrade: "security",
  },
  partialPrefetching: true,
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
