import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    ".vercel/**",
    ".turbo/**",
    "node_modules/**",
    "test/**",
    "public/**",
    "android/**",
    "ios/**",
    "mobile-web/**",
  ]),
]);

export default eslintConfig;
