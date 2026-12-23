// Week view in its states (plan tests 21, 23, 26 and 30), and its layout (plan test 25).

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { exampleWeek } from "../src/test/exampleWeek.ts";
import { halfTargets, slowDelays } from "./fake-picktime.ts";
import { findLayoutFaults } from "./layoutFaults.ts";
import { expect, test } from "./pageTest.ts";

const widths = [360, 375, 600, 840, 1024, 1280, 1600];
const themes = ["light", "dark"] as const;

const oneDayMissing = exampleWeek.map((day) =>
    day.date === "2026-12-23"
        ? { date: day.date, loaded: false, free: null }
        : day,
);

async function answerWeek(page: Page, days: unknown = exampleWeek) {
    await page.route("/api/week", (route) => route.fulfill({ json: { days } }));
}

async function failWeek(page: Page) {
    await page.route("/api/week", (route) =>
        route.fulfill({ status: 500, json: {} }),
    );
}

const bar = (page: Page) => page.getByRole("status");

async function weekIsShown(page: Page) {
    await expect(bar(page)).toHaveText("Pick the hours you want.");
}

// As when the archer opens this tab again.
async function comeBack(page: Page) {
    await page.evaluate(() =>
        document.dispatchEvent(
            new Event("visibilitychange", { bubbles: true }),
        ),
    );
}

// Each state of the page, and how to get there.
const states = {
    loading: async (page: Page) => {
        // The test answers nothing, so the page keeps loading.
        await page.route("/api/week", () => {});
        await page.goto("/");
        await expect(bar(page)).toHaveText("Loading this week’s bookings…");
    },
    "Picktime down": async (page: Page) => {
        await failWeek(page);
        await page.goto("/");
        await expect(
            page.getByRole("heading", { name: "Picktime isn’t answering" }),
        ).toBeVisible();
    },
    "one day missing": async (page: Page) => {
        await answerWeek(page, oneDayMissing);
        await page.goto("/");
        await expect(page.getByRole("alert")).toContainText(
            "Wed 23 didn’t load",
        );
    },
    "old bookings": async (page: Page) => {
        await page.goto("/");
        await weekIsShown(page);
        await failWeek(page);
        await page.clock.setFixedTime(new Date("2026-12-20T19:45:00Z"));
        await comeBack(page);
        await expect(page.getByRole("alert")).toContainText(
            "Couldn’t get the latest bookings. These are from 19:30.",
        );
        await weekIsShown(page);
    },
};

for (const colorScheme of themes) {
    test.describe(`in ${colorScheme} mode`, () => {
        // Without motion, axe does not read a colour in the middle of the pulse.
        test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

        for (const [name, open] of Object.entries(states)) {
            test(`${name}: no fault in the layout or the accessibility`, async ({
                page,
            }) => {
                await open(page);
                await page.evaluate(() => document.fonts.ready);

                for (const width of widths) {
                    await page.setViewportSize({ width, height: 900 });
                    expect
                        .soft(await findLayoutFaults(page), `at ${width} px`)
                        .toEqual([]);
                }
                for (const width of [375, 1280]) {
                    await page.setViewportSize({ width, height: 900 });
                    const { violations } = await new AxeBuilder({
                        page,
                    }).analyze();
                    expect.soft(violations, `at ${width} px`).toEqual([]);
                }
            });
        }
    });
}

test("the bars are in two rows on a phone, and at least 4 px wide at 360 px", async ({
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 900 });
    await page.goto("/");
    await weekIsShown(page);

    const { bars, narrowest } = await measureBars(page);

    expect(narrowest).toBeGreaterThanOrEqual(4);
    // Targets 1 and 2 above, 3 and 4 below. Bar a is left of bar b.
    const [oneA, oneB, twoA, twoB, threeA, threeB, fourA, fourB] = bars;
    expect([oneB.y, twoA.y, twoB.y]).toEqual([oneA.y, oneA.y, oneA.y]);
    expect([threeB.y, fourA.y, fourB.y]).toEqual([
        threeA.y,
        threeA.y,
        threeA.y,
    ]);
    expect(threeA.y).toBeGreaterThan(oneA.y);
    expect(threeA.x).toBe(oneA.x);
    expect(fourB.x).toBe(twoB.x);
    expect(oneA.x < oneB.x && oneB.x < twoA.x && twoA.x < twoB.x).toBe(true);
});

test("the bars are in one row from 600 px", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await page.goto("/");
    await weekIsShown(page);

    const { bars, narrowest } = await measureBars(page);

    expect(narrowest).toBeGreaterThanOrEqual(4);
    expect(new Set(bars.map((box) => box.y)).size).toBe(1);
    const across = bars.map((box) => box.x);
    expect(across).toEqual([...across].sort((a, b) => a - b));
});

// The bars of one cell, and the narrowest bar of all. A bar has no name of its own, because
// the label of its cell says the same in words.
async function measureBars(page: Page) {
    const boxes = await page
        .getByRole("button", { name: /, free targets / })
        .evaluateAll((cells) =>
            cells.map((cell) =>
                [...cell.querySelectorAll("i")].map((bar) => {
                    const { x, y, width } = bar.getBoundingClientRect();
                    return { x: Math.round(x), y: Math.round(y), width };
                }),
            ),
        );

    for (const cell of boxes) {
        expect(cell).toHaveLength(8);
    }
    return {
        bars: boxes[0],
        narrowest: Math.min(...boxes.flat().map((box) => box.width)),
    };
}

test("the red bars are the booked half-targets", async ({ page }) => {
    await page.goto("/");
    await weekIsShown(page);
    const red = "rgb(220, 47, 61)";

    // 1a, 1b, 2b and 3b are booked.
    const colours = await page
        .getByRole("button", {
            name: "Tuesday 22 December, 18:00, free targets 2a, 3a, 4a, 4b",
        })
        .evaluate((cell) =>
            [...cell.querySelectorAll("i")].map(
                (bar) => getComputedStyle(bar).backgroundColor,
            ),
        );
    expect(colours.map((colour) => colour === red)).toEqual([
        true,
        true,
        false,
        true,
        false,
        true,
        false,
        false,
    ]);

    const full = page.getByRole("button", {
        name: "Thursday 24 December, 18:00, full",
    });
    await expect(full).toHaveText("Full");
    await expect(full).toHaveCSS("background-color", red);
});

test("the day headings stay in view while the hours scroll on a phone", async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 553 });
    await page.goto("/");
    await weekIsShown(page);
    const heading = page.getByRole("button", { name: "Open Tue 22" });
    const hour = (time: string) =>
        page.getByRole("button", {
            name: `Tuesday 22 December, ${time}, free`,
        });

    await hour("22:00").scrollIntoViewIfNeeded();

    await expect(heading).toBeInViewport({ ratio: 1 });
    // Pressing it works, so no hour lies over it.
    await heading.click({ trial: true });
});

test("the headings and the Book bar never cover the hour with the keyboard's focus", async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 553 });
    await page.goto("/");
    await weekIsShown(page);
    const bookBar = page.getByRole("contentinfo");
    const heading = page.getByRole("button", { name: "Open Tue 22" });
    const covered: string[] = [];

    async function moveThroughTheHours(from: string, key: string) {
        await page
            .getByRole("button", { name: `Tuesday 22 December, ${from}, free` })
            .focus();
        for (let presses = 0; presses < 9 * 8; presses++) {
            await page.keyboard.press(key);
            // WebKit scrolls in the next frame.
            await page.evaluate(
                () =>
                    new Promise((done) =>
                        requestAnimationFrame(() =>
                            requestAnimationFrame(done),
                        ),
                    ),
            );
            const hour = page.locator(":focus");
            const box = (await hour.boundingBox())!;
            const top = (await heading.boundingBox())!;
            const bottom = (await bookBar.boundingBox())!;
            // Half a pixel, because browsers round positions.
            if (
                box.y < top.y + top.height - 0.5 ||
                box.y + box.height > bottom.y + 0.5
            ) {
                covered.push(
                    `${key}: ${await hour.getAttribute("aria-label")}`,
                );
            }
        }
    }
    await moveThroughTheHours("07:00", "Tab");
    await moveThroughTheHours("22:00", "Shift+Tab");

    expect(covered).toEqual([]);
});

test("opening a day shows its name and the way back, and keeps the keyboard's place", async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 553 });
    await page.goto("/");
    await weekIsShown(page);
    await page
        .getByRole("button", { name: "Tuesday 22 December, 22:00, free" })
        .scrollIntoViewIfNeeded();

    await page.getByRole("button", { name: "Open Tue 22" }).click();

    const heading = page.getByRole("heading", { name: "Tuesday 22 December" });
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect(heading).toBeFocused();
    await expect(
        page.getByRole("button", { name: "Week", exact: true }),
    ).toBeInViewport({ ratio: 1 });
});

test("the key is beside the dates from 1024 px, and under them before that", async ({
    page,
}) => {
    await page.goto("/");
    await weekIsShown(page);
    const heading = page.getByRole("heading", { name: "20 to 27 December" });
    const yourPick = page.getByText("Your pick");
    const card = page.locator("main section").first();
    const isBeside = async () => {
        const dates = await heading.boundingBox();
        const last = await yourPick.boundingBox();
        return last!.y < dates!.y + dates!.height;
    };

    await page.setViewportSize({ width: 1023, height: 900 });
    expect(await isBeside()).toBe(false);

    await page.setViewportSize({ width: 1024, height: 900 });
    expect(await isBeside()).toBe(true);
    // At the far right, next to the card's padding of 14 px.
    const cardBox = await card.boundingBox();
    const last = await yourPick.boundingBox();
    expect(last!.x + last!.width).toBeCloseTo(
        cardBox!.x + cardBox!.width - 14,
        0,
    );
});

test("the plain cells pulse while the week loads, unless the device asks for less motion", async ({
    page,
}) => {
    await states.loading(page);
    const cell = page.getByRole("button", {
        name: "Tuesday 22 December, 17:00, loading",
    });

    await expect(cell).not.toHaveCSS("animation-name", "none");
    // The details can be filled in at the same time.
    await page.getByLabel("First name").fill("Robin");
    await expect(page.getByLabel("First name")).toHaveValue("Robin");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(cell).toHaveCSS("animation-name", "none");
});

test("an hour looks past, not booked, from the minute it starts", async ({
    page,
}) => {
    await page.clock.setFixedTime(new Date("2026-12-20T19:59:59Z"));
    await page.goto("/");
    await weekIsShown(page);
    await expect(
        page.getByRole("button", { name: /^Sunday 20 December, 20:00, free/ }),
    ).toBeVisible();

    await page.clock.setFixedTime(new Date("2026-12-20T20:00:00Z"));

    // The page looks at the clock every 5 seconds.
    const started = page.getByRole("button", {
        name: "Sunday 20 December, 20:00, past",
    });
    await expect(started).toBeVisible({ timeout: 10_000 });
    await expect(started).toBeDisabled();
    await expect(started).toHaveText("");
    await expect(started).not.toHaveCSS("background-color", "rgb(220, 47, 61)");
    await expect(
        page.getByRole("button", { name: /^Sunday 20 December, 21:00, free/ }),
    ).toBeVisible();
});

test.describe("on a device in another time zone", () => {
    const hourNames = (page: Page) =>
        page
            .locator("main")
            .getByRole("button", { name: /^Open |December/ })
            .evaluateAll((cells) =>
                cells.map((cell) => cell.getAttribute("aria-label")),
            );

    // In Los Angeles it is still the morning. In Kiritimati it is already the next day.
    for (const timezoneId of ["America/Los_Angeles", "Pacific/Kiritimati"]) {
        test(`the week is the same in ${timezoneId}`, async ({
            page,
            browser,
            baseURL,
        }) => {
            const away = await browser.newContext({ timezoneId, baseURL });
            const awayPage = await away.newPage();
            await awayPage.clock.setFixedTime(new Date("2026-12-20T19:30:00Z"));
            await answerWeek(awayPage);
            await Promise.all([page.goto("/"), awayPage.goto("/")]);
            await Promise.all([weekIsShown(page), weekIsShown(awayPage)]);

            const names = await hourNames(awayPage);

            // 8 day headings, and 16 hours for each day.
            expect(names).toHaveLength(8 + 8 * 16);
            expect(names).toContain("Sunday 20 December, 19:00, past");
            expect(names).toEqual(await hourNames(page));
            await expect(
                awayPage.getByRole("heading", { name: "20 to 27 December" }),
            ).toBeVisible();
            await away.close();
        });
    }
});

test("the week shows within 5 seconds on a slow connection", async ({
    page,
    browserName,
}) => {
    test.skip(
        browserName !== "chromium",
        "Only Chromium can slow a page down.",
    );
    const latencyMs = 150;
    // The API reads 8 days of 8 half-targets, 16 at a time.
    const picktimeMs = ((8 * halfTargets.length) / 16) * slowDelays.readDelayMs;
    // Playwright gives this answer itself, so the slow connection does not slow it.
    await page.route("/api/week", async (route) => {
        await new Promise((done) => setTimeout(done, picktimeMs + latencyMs));
        await route.fulfill({ json: { days: exampleWeek } });
    });
    const devTools = await page.context().newCDPSession(page);
    await devTools.send("Network.enable");
    await devTools.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: latencyMs,
        downloadThroughput: (1.6 * 1000 * 1000) / 8,
        uploadThroughput: (1.6 * 1000 * 1000) / 8,
    });

    const start = Date.now();
    await page.goto("/", { waitUntil: "commit" });
    await expect(
        page.getByRole("button", { name: /, full$/ }).first(),
    ).toBeVisible({ timeout: 20_000 });

    const seconds = (Date.now() - start) / 1000;
    expect(seconds).toBeLessThan(5);
});
