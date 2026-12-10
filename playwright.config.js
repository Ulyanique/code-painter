import { defineConfig } from "@playwright/test";

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  timeout: 60_000,
  expect: {
    timeout: 20_000,
  },
  use: {
    baseURL: "http://127.0.0.1:4174",
    browserName: "chromium",
    headless: true,
    serviceWorkers: "block",
    viewport: { width: 1440, height: 960 },
    launchOptions: {
      args: ["--enable-unsafe-swiftshader"],
      ...(executablePath ? { executablePath } : {}),
    },
  },
  webServer: {
    command: "node scripts/test-server.mjs",
    url: "http://127.0.0.1:4174/",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
