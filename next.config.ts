import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The PDF booklet library and Stripe run on the server only.
  serverExternalPackages: ["pdf-lib"],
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
