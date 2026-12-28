import { defineConfig } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT || 4173);
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${port}`;
const demo = process.env.PW_DEMO === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    headless: !demo,
    ...(demo && { channel: "chrome", launchOptions: { slowMo: 1000 } }),
    serviceWorkers: "block",
    locale: "vi-VN",
    trace: "on-first-retry",
  },
  webServer: {
    command: demo
      ? `npx vite --host 127.0.0.1 --port ${port} --strictPort`
      : `npm run build && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      DEV_PORT: String(port),
    },
  },
});
