// Day view in its states (plan tests 21 and 30), and its layout (plan test 25).

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { exampleWeek } from "../src/test/exampleWeek.ts";
import { findLayoutFaults } from "./layoutFaults.ts";
import { expect, test } from "./pageTest.ts";
import {
    answerWeek,
    hourText,
    states,
    themes,
    weekIsShown,
    widths,
} from "./weekStates.ts";

const red = "rgb(220, 47, 61)";

async function openDay(page: Page, day: string) {
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await page.getByRole("button", { name: day, exact: true }).click();
}

async function openPage(page: Page) {
    await page.goto("/");
    await weekIsShown(page);
}

// The day to look at in each state. Thursday has the busiest hours, and today has past ones.
const dayStates = {
    "a busy day": { open: openPage, day: "Thu 24" },
    today: { open: openPage, day: "Sun 20" },
    loading: { open: states.loading, day: "Tue 22" },
    "Picktime down": { open: states["Picktime down"], day: "Tue 22" },
    "one day missing": { open: states["one day missing"], day: "Wed 23" },
    "old bookings": { open: states["old bookings"], day: "Tue 22" },
};

for (const colorScheme of themes) {
    test.describe(`in ${colorScheme} mode`, () => {
        // Without motion, axe does not read a colour in the middle of the pulse.
        test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

        for (const [name, { open, day }] of Object.entries(dayStates)) {
            test(`${name}: no fault in the layout or the accessibility`, async ({
                page,
            }) => {
                await open(page);
                await openDay(page, day);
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

test("the day that did not load shows a message in place of its hours", async ({
    page,
}) => {
    await states["one day missing"](page);

    await openDay(page, "Wed 23");

    const alert = page.getByRole("alert");
    await expect(
        alert.getByRole("heading", { name: "Wed 23 didn’t load" }),
    ).toBeVisible();
    await expect(
        alert.getByRole("button", { name: "Try again" }),
    ).toBeVisible();
    await expect(hourText(page, "07:00")).toHaveCount(0);

    await page.getByRole("button", { name: "Thu 24", exact: true }).click();
    await expect(alert).toHaveCount(0);
    await expect(hourText(page, "07:00")).toBeVisible();
});

test("a booked half-target is red, and a past one is a dash like the key's", async ({
    page,
}) => {
    await openPage(page);
    await openDay(page, "Tue 22");
    const cell = (name: string) => page.getByRole("button", { name });
    const picture = async (name: string) =>
        cell(name).evaluate((e) => getComputedStyle(e).backgroundImage);

    expect(
        await picture("Target 2b, Tuesday 22 December, 17:00, booked"),
    ).toContain(red);
    expect(await picture("Target 2a, Tuesday 22 December, 17:00, free")).toBe(
        "none",
    );

    await page.getByRole("button", { name: "Sun 20", exact: true }).click();
    // 1a was booked at 19:00, and the hour has started.
    const past = cell("Target 1a, Sunday 20 December, 19:00, past");
    await expect(past).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(past).toHaveCSS("background-size", "12px 2px");
    const dash = await past.evaluate(
        (e) => getComputedStyle(e).backgroundImage,
    );
    expect(dash).toContain("linear-gradient");
    expect(dash).not.toContain(red);
    await expect(
        page.getByText("Past", { exact: true }).locator("i"),
    ).toHaveCSS("background-image", dash);
});

test("the number of booked half-targets turns red when more than 5 are booked", async ({
    page,
}) => {
    await openPage(page);
    await openDay(page, "Thu 24");
    const count = (time: string) =>
        hourText(page, time).locator("xpath=following-sibling::span");

    await expect(count("17:00")).toHaveText("5");
    await expect(count("17:00")).toHaveCSS("color", "rgb(91, 100, 110)");
    await expect(count("18:00")).toHaveText("8");
    await expect(count("18:00")).toHaveCSS("color", "rgb(194, 32, 47)");

    // A lighter red on the dark card. axe does not check a text of one character.
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(count("18:00")).toHaveCSS("color", "rgb(255, 143, 153)");
});

test("the number is already red when 6 are booked", async ({ page }) => {
    // Everything is booked at 18:00 on Thursday. Here 1a and 1b are free.
    await answerWeek(
        page,
        exampleWeek.map((day) =>
            day.loaded && day.date === "2026-12-24"
                ? {
                      ...day,
                      free: {
                          ...day.free,
                          "1a": [...day.free["1a"], 18],
                          "1b": [...day.free["1b"], 18],
                      },
                  }
                : day,
        ),
    );
    await openPage(page);
    await openDay(page, "Thu 24");

    const count = hourText(page, "18:00").locator(
        "xpath=following-sibling::span",
    );
    await expect(count).toHaveText("6");
    await expect(count).toHaveCSS("color", "rgb(194, 32, 47)");
});

test("a whole target picture sits over each pair", async ({ page }) => {
    await openPage(page);
    await openDay(page, "Tue 22");

    for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const target of [1, 2, 3, 4]) {
            const picture = page.getByRole("img", { name: `Target ${target}` });
            const box = (await picture.boundingBox())!;
            const cellBox = async (half: string) =>
                (await page
                    .getByRole("button", {
                        name: `Target ${target}${half}, Tuesday 22 December, 07:00`,
                    })
                    .boundingBox())!;
            const a = await cellBox("a");
            const b = await cellBox("b");
            const middleOfPair = (a.x + b.x + b.width) / 2;
            expect(Math.abs(box.x + box.width / 2 - middleOfPair)).toBeLessThan(
                1,
            );

            // The names under the picture do not cover its last pixels.
            const isWhole = await picture.evaluate((svg) => {
                const { x, bottom, width } = svg.getBoundingClientRect();
                return svg.contains(
                    document.elementFromPoint(x + width / 2, bottom - 1),
                );
            });
            expect(isWhole, `target ${target} at ${width} px`).toBe(true);
        }
    }
});

test("the key is beside the date on a wide screen, and under it on a phone", async ({
    page,
}) => {
    await openPage(page);
    await openDay(page, "Tue 22");
    const heading = page.getByRole("heading", { name: "Tuesday 22 December" });
    const isBeside = async () => {
        const date = (await heading.boundingBox())!;
        const firstInKey = (await page
            .getByText("Free", { exact: true })
            .boundingBox())!;
        return firstInKey.y < date.y + date.height;
    };

    // The key of the week is still under its heading at 840 px.
    for (const width of [840, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await isBeside(), `at ${width} px`).toBe(true);
    }

    await page.setViewportSize({ width: 375, height: 900 });
    expect(await isBeside()).toBe(false);
});

for (const view of ["Day", "Week"]) {
    test(`the hours around it do not cover the keyboard's ring in ${view} view`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 375, height: 900 });
        await openPage(page);
        await openDay(page, "Tue 22");
        await page.getByRole("button", { name: view, exact: true }).click();
        const hour = page.getByRole("button", {
            name:
                view === "Day"
                    ? "Target 2a, Tuesday 22 December, 09:00, free"
                    : "Tuesday 22 December, 09:00, free targets",
        });
        await hour.focus();
        // A key press, so that the browser shows the ring.
        await page.keyboard.press("Tab");
        await page.keyboard.press("Shift+Tab");
        await expect(hour).toBeFocused();

        const box = (await hour.boundingBox())!;
        const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        // The ring is from 2 to 5 px outside the hour.
        const ring = {
            above: { x: middle.x, y: box.y - 3.5 },
            right: { x: box.x + box.width + 3.5, y: middle.y },
            below: { x: middle.x, y: box.y + box.height + 3.5 },
            left: { x: box.x - 3.5, y: middle.y },
        };
        const colours = await coloursAt(page, Object.values(ring));
        expect(colours).toEqual(Array(4).fill(colours[0]));
        expect(colours[0]).toBe(
            await hour.evaluate((e) => getComputedStyle(e).outlineColor),
        );
    });
}

// The colours on the screen, which also show what is covered.
async function coloursAt(page: Page, points: { x: number; y: number }[]) {
    const picture = (await page.screenshot()).toString("base64");
    return page.evaluate(
        async ({ picture, points }) => {
            const bytes = Uint8Array.from(atob(picture), (c) =>
                c.charCodeAt(0),
            );
            const image = await createImageBitmap(new Blob([bytes]));
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext("2d")!;
            context.drawImage(image, 0, 0);
            // The picture is bigger than the page on a screen like Safari's.
            const scale = image.width / window.innerWidth;
            return points.map(({ x, y }) => {
                const [r, g, b] = context.getImageData(
                    Math.floor(x * scale),
                    Math.floor(y * scale),
                    1,
                    1,
                ).data;
                return `rgb(${r}, ${g}, ${b})`;
            });
        },
        { picture, points },
    );
}

test("a red square takes the place of the word Booked before 840 px", async ({
    page,
}) => {
    await openPage(page);
    await openDay(page, "Tue 22");
    const word = page.locator("b", { hasText: "Booked" });
    const square = page.getByRole("img", { name: "Booked" });

    await page.setViewportSize({ width: 839, height: 900 });
    await expect(word).toBeHidden();
    await expect(square).toBeVisible();

    await page.setViewportSize({ width: 840, height: 900 });
    await expect(word).toBeVisible();
    await expect(square).toBeHidden();
});

test("the whole day fits the height of a laptop's screen", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openPage(page);
    await openDay(page, "Tue 22");

    const last = await page
        .getByRole("button", { name: /^Target 4b, .* 22:00, free$/ })
        .boundingBox();
    const bookBar = await page.getByRole("contentinfo").boundingBox();

    expect(last!.y + last!.height).toBeLessThan(bookBar!.y);
});

test("the names of the half-targets stay in view while the hours scroll on a phone", async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 553 });
    await openPage(page);
    await openDay(page, "Tue 22");
    const name = page.getByText("2a", { exact: true }).last();
    const hour = page.getByRole("button", {
        name: "Target 2a, Tuesday 22 December, 22:00, free",
    });

    await hour.scrollIntoViewIfNeeded();

    await expect(name).toBeInViewport({ ratio: 1 });
    // Nothing lies over the name, and it is over its own column.
    await name.click({ trial: true });
    const nameBox = (await name.boundingBox())!;
    const hourBox = (await hour.boundingBox())!;
    expect(Math.round(nameBox.x)).toBe(Math.round(hourBox.x));
    expect(Math.round(nameBox.width)).toBe(Math.round(hourBox.width));
});

test("the pulsing hours do not lie over the names while the week loads", async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 553 });
    await states.loading(page);
    await openDay(page, "Tue 22");
    const name = page.getByText("2a", { exact: true }).last();
    // The middle of the 12:00 hour goes behind the names.
    await page
        .getByRole("button", { name: /^Target 2a, .* 12:00, loading$/ })
        .evaluate((hour) => {
            const { top, height } = hour.getBoundingClientRect();
            window.scrollBy(0, top + height / 2 - 12);
        });

    const isOnTop = await name.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        // elementsFromPoint also gives a disabled button.
        return (
            document.elementsFromPoint(x + width / 2, y + height / 2)[0] ===
            element
        );
    });

    expect(isOnTop).toBe(true);
});

test("the names and the Book bar never cover the hour with the keyboard's focus", async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 553 });
    await openPage(page);
    await openDay(page, "Tue 22");
    const name = page.getByText("2a", { exact: true }).last();
    const bookBar = page.getByRole("contentinfo");
    const covered: string[] = [];

    // Every hour that is free on Tuesday: 8 targets for 16 hours, less the 11 booked.
    async function moveThroughTheHours(from: string, key: string) {
        await page.getByRole("button", { name: from }).focus();
        for (let presses = 1; presses < 8 * 16 - 11; presses++) {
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
            const top = (await name.boundingBox())!;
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
        return page.locator(":focus").getAttribute("aria-label");
    }

    const first = "Target 1a, Tuesday 22 December, 07:00, free";
    const last = "Target 4b, Tuesday 22 December, 22:00, free";
    expect(await moveThroughTheHours(first, "Tab")).toBe(last);
    expect(await moveThroughTheHours(last, "Shift+Tab")).toBe(first);
    expect(covered).toEqual([]);
});

test("the hours pulse while the week loads, unless the device asks for less motion", async ({
    page,
}) => {
    await states.loading(page);
    await openDay(page, "Tue 22");
    const cell = page.getByRole("button", {
        name: "Target 1a, Tuesday 22 December, 17:00, loading",
    });

    await expect(cell).not.toHaveCSS("animation-name", "none");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(cell).toHaveCSS("animation-name", "none");
});

test("an hour turns past while the day is open, and its number goes", async ({
    page,
}) => {
    await page.clock.setFixedTime(new Date("2026-12-20T19:59:59Z"));
    await openPage(page);
    await openDay(page, "Sun 20");
    const count = hourText(page, "20:00").locator(
        "xpath=following-sibling::span",
    );
    await expect(count).toHaveText("0");

    await page.clock.setFixedTime(new Date("2026-12-20T20:00:00Z"));

    // The page looks at the clock every 5 seconds.
    const started = page.getByRole("button", {
        name: "Target 1a, Sunday 20 December, 20:00, past",
    });
    await expect(started).toBeVisible({ timeout: 10_000 });
    await expect(started).toBeDisabled();
    await expect(count).toHaveText("");
});
