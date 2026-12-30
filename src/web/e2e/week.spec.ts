// Week view in its states (plan tests 21, 23, 26 and 30), and its layout (plan test 25).

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { exampleWeek } from "../src/test/exampleWeek.ts";
import { halfTargets, slowDelays } from "./fake-picktime.ts";
import { findLayoutFaults } from "./layoutFaults.ts";
import { expect, test } from "./pageTest.ts";
import {
    answerWeek,
    readFocusedHour,
    states,
    themes,
    weekIsShown,
    widths,
} from "./weekStates.ts";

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

// The example week is short: "20 to 27 December". These have longer dates.
for (const date of ["2026-09-28", "2026-11-25", "2026-12-30"]) {
    test(`the dates, the key and the day buttons do not wrap in the week from ${date}`, async ({
        page,
    }) => {
        // The page takes the dates from the clock until the week is there.
        await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
        await page.route("/api/week", () => {});
        await page.goto("/");
        // As a scrollbar does. The test's browsers have none.
        await page.evaluate(() => {
            document.body.style.paddingRight = "15px";
            return document.fonts.ready;
        });

        for (const width of [840, 1024, 1060, 1099, 1100, 1140, 1280]) {
            await page.setViewportSize({ width, height: 900 });

            expect.soft(await findWrapped(page), `at ${width} px`).toEqual([]);
            for (const space of await spaceInDayButtons(page)) {
                expect.soft(space.side, `at ${width} px`).toBeGreaterThan(2);
                // In the middle of the button, from top to bottom.
                expect
                    .soft(Math.abs(space.above - space.below), `at ${width} px`)
                    .toBeLessThan(6);
            }
        }
    });
}

// The room around the text of each day button.
function spaceInDayButtons(page: Page) {
    return page
        .getByRole("group", { name: "Days" })
        .getByRole("button")
        .evaluateAll((buttons) =>
            buttons.map((button) => {
                const range = document.createRange();
                range.selectNodeContents(button);
                const text = range.getBoundingClientRect();
                const box = button.getBoundingClientRect();
                return {
                    side: Math.min(
                        text.left - box.left,
                        box.right - text.right,
                    ),
                    above: text.top - box.top,
                    below: box.bottom - text.bottom,
                };
            }),
        );
}

// The parts at the top of the week with text on more than one line.
function findWrapped(page: Page): Promise<(string | null)[]> {
    return page.evaluate(() => {
        const parts = [
            ...document.querySelectorAll(
                "main h2, main h2 + div p, main h2 + div span:not([aria-hidden] *), [aria-label=Days] button",
            ),
        ];
        const isWrapped = (part: Element) => {
            const range = document.createRange();
            range.selectNodeContents(part);
            const lines = [...range.getClientRects()].filter(
                ({ width }) => width > 0,
            );
            // On one line, each piece of text reaches the middle of the first one.
            const middle = (lines[0].top + lines[0].bottom) / 2;
            return lines.some(
                ({ top, bottom }) => top > middle || bottom < middle,
            );
        };

        return parts.filter(isWrapped).map((part) => part.textContent);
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

// Windows computers often show a page at 125%, where a gap of 2px is 2.5 pixels.
for (const view of ["Week", "Day"]) {
    test(`the hours and their gaps look equal in ${view} view, at each scale of the screen`, async ({
        page,
    }) => {
        await page.goto("/");
        await weekIsShown(page);
        await page.getByRole("button", { name: view, exact: true }).click();
        const names = view === "Week" ? "Sunday 27 December" : "Target 4b";
        const hours = page.getByRole("button", { name: names });
        await expect(hours).toHaveCount(16);

        for (const height of [700, 864, 960, 1000, 1300]) {
            await page.setViewportSize({ width: 1280, height });
            // In hundredths of a pixel, because Firefox gives 44.00000762939453 for 44.
            const places = await hours.evaluateAll((buttons) =>
                buttons
                    .map((button) => button.getBoundingClientRect())
                    .map(({ top, bottom }) => ({
                        top: Math.round(top * 100) / 100,
                        bottom: Math.round(bottom * 100) / 100,
                    })),
            );
            for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
                const heights = places.map(
                    ({ top, bottom }) =>
                        Math.round(bottom * scale) - Math.round(top * scale),
                );
                const gaps = places
                    .slice(1)
                    .map(
                        ({ top }, index) =>
                            Math.round(top * scale) -
                            Math.round(places[index].bottom * scale),
                    );
                expect
                    .soft(
                        [new Set(heights).size, new Set(gaps).size],
                        `${height} px high at ${scale}`,
                    )
                    .toEqual([1, 1]);
            }
        }
    });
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
    const bookBar = await page.getByRole("contentinfo").elementHandle();
    const heading = page.getByRole("button", { name: "Open Tue 22" });
    const covered: string[] = [];

    async function moveThroughTheHours(from: string, key: string) {
        await page
            .getByRole("button", { name: `Tuesday 22 December, ${from}, free` })
            .focus();
        for (let presses = 0; presses < 9 * 8; presses++) {
            await page.keyboard.press(key);
            const hour = await readFocusedHour(heading, bookBar);
            if (hour.isCovered) {
                covered.push(`${key}: ${hour.name}`);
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
    // A dash and no fill, so that it does not look like a free hour either.
    await expect(started).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(started).toHaveCSS("background-size", "12px 2px");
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
