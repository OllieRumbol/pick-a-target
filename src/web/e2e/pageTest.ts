// The browser tests' own `test`: a fixed clock and the example week, so that every run sees
// the same page (plan section 7.1). A test can answer /api/week in its own way.

import { test as base } from "@playwright/test";
import { exampleWeek } from "../src/test/exampleWeek.ts";

// 19:30 in London on Sunday 20 December 2026, the time in the design's pictures.
const exampleTime = new Date("2026-12-20T19:30:00Z");

export const test = base.extend({
    page: async ({ page }, use) => {
        await page.clock.setFixedTime(exampleTime);
        await page.route("/api/week", (route) =>
            route.fulfill({ json: { days: exampleWeek } }),
        );
        await use(page);
        // Stops a read that is still running. WebKit would send it on to the local API.
        await page.goto("about:blank");
    },
});

export { expect } from "@playwright/test";
