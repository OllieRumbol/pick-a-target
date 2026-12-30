import { readFileSync } from "node:fs";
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

// The fake Picktime's address and the invented token. In the environment they win over
// local.settings.json, which can hold the owner's own settings. So no test can reach the real
// Picktime (plan section 7.1).
const exampleSettings = JSON.parse(
    readFileSync(
        new URL(
            "../PickATarget.Functions/local.settings.example.json",
            import.meta.url,
        ),
        "utf8",
    ),
) as { Values: Record<string, string> };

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
    // The page, and the API and the fake Picktime for wholeApp.spec.ts. A run stops when another
    // program, such as `npm start`, has one of the ports.
    webServer: [
        {
            command: "npx vite preview --port 4173 --strictPort",
            url: baseURL,
        },
        { command: "npm run fake", port: 7072 },
        {
            command: "npm run api",
            env: exampleSettings.Values,
            url: "http://localhost:7071/api/week",
            // It builds the API first.
            timeout: 180_000,
        },
    ],
});
