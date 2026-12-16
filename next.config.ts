import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The PDF booklet library and Stripe run on the server only.
  serverExternalPackages: ["pdf-lib"],
  // the booklet draws parts from their real shapes, read from public/parts on the server
  outputFileTracingIncludes: {
    "/api/designs/[id]/files/[format]": ["./public/parts/**/*"],
    "/api/v1/designs/[id]/files/[format]": ["./public/parts/**/*"],
  },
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
