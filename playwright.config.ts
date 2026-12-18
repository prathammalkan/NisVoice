import fs from "node:fs";
import { chromium, defineConfig } from "@playwright/test";

const hasBundledChromium = fs.existsSync(chromium.executablePath());

export default defineConfig({
  testDir: "./playwright",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 390, height: 844 },
    trace: "on-first-retry",
    ...(hasBundledChromium ? {} : { channel: "chrome" }),
  },
  webServer: {
    command: "node scripts/serve-out-e2e.mjs",
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
