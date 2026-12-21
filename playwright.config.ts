import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:3184",
    launchOptions: { executablePath: process.env.CHROME_BIN },
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3184",
    url: "http://127.0.0.1:3184",
    timeout: 60000,
  },
});
