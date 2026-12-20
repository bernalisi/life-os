import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output = a self-contained server for Docker / Cloud Run.
  // Vercel ignores it, so the same config works on both.
  output: "standalone",
  serverExternalPackages: ["@electric-sql/pglite"],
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
