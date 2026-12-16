import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Plain apostrophes in copy are fine in JSX text.
      "react/no-unescaped-entities": "off",
      // Generated SVG previews come from our own API; next/image adds nothing there.
      "@next/next/no-img-element": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".data/**",
    // MediaPipe runtime copied from node_modules at build time
    "public/mediapipe/**",
    ".harness/**",
  ]),
]);

export default eslintConfig;
