import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in Holdfast is per-user and dynamic, so we use the classic
  // request-time rendering model instead of Cache Components.
  cacheComponents: false,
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
