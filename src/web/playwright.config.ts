import { defineConfig, devices } from "@playwright/test";

// The browser tests (plan section 7.1). `npm run e2e` builds the page first. CI runs
// `npm run e2e:built` on the build that the checks made.
//
// Setup, once for each computer: npx playwright install chromium webkit
const baseURL = "http://localhost:4173";
const isCi = process.env.CI !== undefined;

const chromium = { name: "chromium", use: devices["Desktop Chrome"] };
const firefox = { name: "firefox", use: devices["Desktop Firefox"] };
const webkit = { name: "webkit", use: devices["Desktop Safari"] };

export default defineConfig({
    testDir: "e2e",
    // Vitest runs the *.test.ts files in the same folder.
    testMatch: "**/*.spec.ts",
    fullyParallel: true,
    forbidOnly: isCi,
    reporter: isCi ? [["list"], ["html", { open: "never" }]] : "list",
    use: { baseURL, trace: isCi ? "retain-on-failure" : "off" },
    // Playwright's Firefox does not start on the owner's PC, so only CI runs it.
    projects: isCi ? [chromium, firefox, webkit] : [chromium, webkit],
    webServer: {
        // The strict port stops the tests from reading another program's page.
        command: "npx vite preview --port 4173 --strictPort",
        url: baseURL,
    },
});
