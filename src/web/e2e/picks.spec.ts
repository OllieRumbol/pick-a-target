// Picking hours with a mouse, a finger and the keyboard (plan tests 28, 29 and 31), and the
// layout with picks (plan test 25).

import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { findLayoutFaults } from "./layoutFaults.ts";
import { expect, test } from "./pageTest.ts";
import {
    answerWeek,
    barStatus,
    themes,
    weekIsShown,
    widths,
} from "./weekStates.ts";

// High enough for every hour of the week. A drag goes to places on the screen, so an hour
// under the Book bar would not get it.
test.use({ viewport: { width: 1280, height: 1200 } });

const monday = "Monday 21 December";
const tuesday = "Tuesday 22 December";
const wednesday = "Wednesday 23 December";
const thursday = "Thursday 24 December";

// An hour in week view. Its name goes on with its state, which changes.
const inWeek = (page: Page, day: string, time: string) =>
    page.getByRole("button", { name: `${day}, ${time}, ` });

const inDay = (page: Page, target: string, time: string) =>
    page.getByRole("button", {
        name: `Target ${target}, ${tuesday}, ${time}, `,
    });

const chips = (page: Page) =>
    page.getByRole("contentinfo").getByRole("listitem");

const clear = (page: Page) =>
    page.getByRole("button", { name: "Clear all your picks" });

async function openWeek(page: Page) {
    await page.goto("/");
    await weekIsShown(page);
    await page.getByLabel("Your target").selectOption("2b");
}

const afterTwoFrames = (page: Page) =>
    page.evaluate(
        () =>
            new Promise((done) =>
                requestAnimationFrame(() => requestAnimationFrame(done)),
            ),
    );

async function middleOf(hour: Locator) {
    const box = (await hour.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Goes from place to place in one jump each, as a fast mouse does.
async function drag(page: Page, ...hours: Locator[]) {
    const [first, ...others] = hours;
    const start = await middleOf(first);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const hour of others) {
        const place = await middleOf(hour);
        await page.mouse.move(place.x, place.y);
    }
    await page.mouse.up();
}

test.describe("with a mouse", () => {
    test("a fast drag picks every hour on its way, and a drag from a pick unpicks", async ({
        page,
    }) => {
        await openWeek(page);

        await drag(
            page,
            inWeek(page, monday, "07:00"),
            inWeek(page, monday, "14:00"),
        );
        await expect(chips(page)).toHaveText(["Mon 21, 2b, 07:00 to 15:00×"]);

        await drag(
            page,
            inWeek(page, monday, "08:00"),
            inWeek(page, monday, "10:00"),
        );
        await expect(chips(page)).toHaveText([
            "Mon 21, 2b, 07:00 to 08:00×",
            "Mon 21, 2b, 11:00 to 15:00×",
        ]);
    });

    test("a drag goes over hours that are full, and picks none of them", async ({
        page,
    }) => {
        await openWeek(page);

        // Thursday is full from 18:00. The way on to Wednesday starts at the bottom.
        await drag(
            page,
            inWeek(page, thursday, "16:00"),
            inWeek(page, thursday, "21:00"),
            inWeek(page, wednesday, "21:00"),
        );

        await expect(chips(page)).toHaveText([
            "Wed 23, 2b, 21:00 to 22:00×",
            "Thu 24, 1b, 16:00 to 18:00×",
        ]);
    });

    test("a drag in week view keeps its hours on one half-target", async ({
        page,
    }) => {
        await openWeek(page);

        // 2b is Your target, and it is booked from 16:00.
        await drag(
            page,
            inWeek(page, tuesday, "14:00"),
            inWeek(page, tuesday, "15:00"),
        );
        await expect(chips(page)).toHaveText(["Tue 22, 2b, 14:00 to 16:00×"]);
        await inWeek(page, tuesday, "16:00").click();

        await expect(chips(page)).toHaveText(["Tue 22, 1a, 14:00 to 17:00×"]);
    });

    test("a drag in day view goes over a booked hour", async ({ page }) => {
        await openWeek(page);
        await page.getByRole("button", { name: "Open Tue 22" }).click();

        await drag(
            page,
            inDay(page, "2b", "14:00"),
            inDay(page, "2b", "21:00"),
        );

        // 2b is booked from 16:00 to 20:00.
        await expect(chips(page)).toHaveText([
            "Tue 22, 2b, 14:00 to 16:00×",
            "Tue 22, 2b, 20:00 to 22:00×",
        ]);
    });

    test("a drag ends when the button comes up outside the hours", async ({
        page,
    }) => {
        await openWeek(page);
        const start = await middleOf(inWeek(page, tuesday, "07:00"));
        const later = await middleOf(inWeek(page, tuesday, "12:00"));

        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(start.x, 5);
        await page.mouse.up();
        // The next press is also outside, and comes in over the hours.
        await page.mouse.down();
        await page.mouse.move(later.x, later.y);
        await page.mouse.up();

        await expect(chips(page)).toHaveText(["Tue 22, 2b, 07:00 to 08:00×"]);
    });

    test("a drag ends at once when the button comes up", async ({ page }) => {
        await openWeek(page);
        const later = await middleOf(inWeek(page, tuesday, "12:00"));

        // The next press can come in over the hours before the browser does anything else.
        await inWeek(page, tuesday, "07:00").evaluate((hour, { x, y }) => {
            const send = (type: string, buttons: number) =>
                hour.dispatchEvent(
                    new PointerEvent(type, {
                        pointerType: "mouse",
                        bubbles: true,
                        buttons,
                        clientX: x,
                        clientY: y,
                    }),
                );
            send("pointerdown", 1);
            send("pointerup", 0);
            send("pointermove", 1);
        }, later);

        await expect(chips(page)).toHaveText(["Tue 22, 2b, 07:00 to 08:00×"]);
    });

    test("a drag ends when the page did not hear that the button came up", async ({
        page,
    }) => {
        await openWeek(page);
        const hour = inWeek(page, tuesday, "08:00");
        const start = await middleOf(hour);
        const later = await middleOf(inWeek(page, tuesday, "12:00"));

        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await hour.dispatchEvent("pointermove", {
            buttons: 0,
            clientX: start.x,
            clientY: start.y,
        });
        await page.mouse.move(later.x, later.y);
        await page.mouse.up();

        await expect(chips(page)).toHaveText(["Tue 22, 2b, 08:00 to 09:00×"]);
    });

    test("a drag out of the hours picks up to the last one, and can come back anywhere", async ({
        page,
    }) => {
        await openWeek(page);
        const start = await middleOf(inWeek(page, tuesday, "20:00"));
        const last = await middleOf(inWeek(page, tuesday, "22:00"));
        const back = await middleOf(
            inWeek(page, "Friday 25 December", "07:00"),
        );

        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(last.x, last.y + 40);
        await expect(chips(page)).toHaveText(["Tue 22, 2b, 20:00 to 23:00×"]);

        await page.mouse.move(back.x, back.y);
        await page.mouse.up();
        await expect(chips(page)).toHaveText([
            "Tue 22, 2b, 20:00 to 23:00×",
            "Fri 25, 2b, 07:00 to 08:00×",
        ]);
    });
});

test.describe("with a finger", () => {
    test.use({ hasTouch: true, viewport: { width: 375, height: 700 } });

    test("a tap picks, and the next tap unpicks", async ({ page }) => {
        await openWeek(page);
        const hour = inWeek(page, tuesday, "09:00");

        await hour.tap();
        await expect(chips(page)).toHaveText(["Tue 22, 2b, 09:00 to 10:00×"]);

        await hour.tap();
        await expect(chips(page)).toHaveCount(0);
        await expect(hour).toHaveAttribute("aria-pressed", "false");
    });

    test("an hour that a tap unpicked does not keep the look of the mouse", async ({
        browser,
        browserName,
        baseURL,
    }) => {
        test.skip(
            browserName === "firefox",
            "Playwright cannot make Firefox a phone.",
        );
        const phone = await browser.newContext({
            baseURL,
            hasTouch: true,
            isMobile: true,
            viewport: { width: 375, height: 700 },
        });
        const page = await phone.newPage();
        await page.clock.setFixedTime(new Date("2026-12-20T19:30:00Z"));
        await answerWeek(page);
        await openWeek(page);
        const hour = inWeek(page, tuesday, "09:00");

        await hour.tap();
        await hour.tap();

        await expect(hour).toHaveAttribute("aria-pressed", "false");
        await expect(hour).toHaveCSS("box-shadow", "none");
        await phone.close();
    });

    for (const view of ["Week", "Day"]) {
        test(`a swipe over the hours scrolls and picks nothing in ${view} view`, async ({
            page,
            browserName,
        }) => {
            await openWeek(page);
            if (view === "Day") {
                await page.getByRole("button", { name: "Open Tue 22" }).tap();
            }
            const hour =
                view === "Day"
                    ? inDay(page, "2a", "08:00")
                    : inWeek(page, tuesday, "08:00");

            // Nothing on the page stops the browser from scrolling with a finger.
            const touchActions = await hour.evaluate((element) => {
                const found = [];
                for (let e: Element | null = element; e; e = e.parentElement) {
                    found.push(getComputedStyle(e).touchAction);
                }
                return [...new Set(found)];
            });
            expect(touchActions).toEqual(["auto"]);

            test.skip(
                browserName !== "chromium",
                "Only Chromium can swipe in a test.",
            );
            const { x, y } = await middleOf(hour);
            const before = await page.evaluate(() => scrollY);
            const devTools = await page.context().newCDPSession(page);
            const touch = (type: "touchStart" | "touchMove", moved: number) =>
                devTools.send("Input.dispatchTouchEvent", {
                    type,
                    touchPoints: [{ x, y: y - moved }],
                });
            await touch("touchStart", 0);
            for (let moved = 20; moved <= 200; moved += 20) {
                await touch("touchMove", moved);
            }
            await devTools.send("Input.dispatchTouchEvent", {
                type: "touchEnd",
                touchPoints: [],
            });

            await expect
                .poll(() => page.evaluate(() => scrollY))
                .toBeGreaterThan(before + 100);
            await expect(chips(page)).toHaveCount(0);
        });
    }

    test("each half-target has the same room for a finger at 360 px", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 700 });
        await openWeek(page);
        await page.getByRole("button", { name: "Open Tue 22" }).tap();

        for (const target of ["2a", "2b", "4a"]) {
            const hour = inDay(page, target, "09:00");
            const width = await hour.evaluate((element) => {
                // Out from behind the Book bar.
                element.scrollIntoView({ block: "center" });
                const { left, right, top } = element.getBoundingClientRect();
                let found = 0;
                for (let x = left - 10; x < right + 10; x += 0.5) {
                    if (document.elementFromPoint(x, top + 9) === element) {
                        found += 0.5;
                    }
                }
                return found;
            });
            expect(width, target).toBeGreaterThanOrEqual(30);
        }
    });
});

test("Enter and Space pick and unpick, also after the mouse", async ({
    page,
}) => {
    await openWeek(page);
    await inWeek(page, tuesday, "07:00").click();
    const hour = inWeek(page, tuesday, "09:00");
    await hour.focus();

    for (const key of ["Enter", "Space"]) {
        await page.keyboard.press(key);
        await expect(hour).toHaveAttribute("aria-pressed", "true");
        await expect(hour).toBeFocused();

        await page.keyboard.press(key);
        await expect(hour).toHaveAttribute("aria-pressed", "false");
        await expect(hour).toBeFocused();
    }
});

test("the × removes one run and Clear removes the rest, and the bookings stay", async ({
    page,
}) => {
    await openWeek(page);
    const names = () =>
        page
            .getByRole("button", { name: / December, / })
            .evaluateAll((hours) => hours.map((hour) => hour.ariaLabel));
    const before = await names();
    await inWeek(page, monday, "09:00").click();
    await drag(
        page,
        inWeek(page, tuesday, "17:00"),
        inWeek(page, tuesday, "19:00"),
    );
    await inWeek(page, wednesday, "09:00").click();
    await expect(chips(page)).toHaveText([
        "Mon 21, 2b, 09:00 to 10:00×",
        "Tue 22, 2a, 17:00 to 20:00×",
        "Wed 23, 2b, 09:00 to 10:00×",
    ]);

    await chips(page).nth(1).getByRole("button").click();
    await expect(chips(page)).toHaveText([
        "Mon 21, 2b, 09:00 to 10:00×",
        "Wed 23, 2b, 09:00 to 10:00×",
    ]);
    // The keyboard goes on from the next one.
    await expect(chips(page).nth(1).getByRole("button")).toBeFocused();

    await clear(page).click();
    await expect(chips(page)).toHaveCount(0);
    await weekIsShown(page);
    expect(await names()).toEqual(before);
});

for (const width of [375, 1280]) {
    test(`the buttons of the Book bar do not scroll the page at ${width} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 600 });
        await openWeek(page);
        for (const day of [monday, tuesday, wednesday]) {
            await inWeek(page, day, "09:00").click();
        }
        const remove = chips(page).getByRole("button");
        const pageStays = async (what: string) => {
            // The browser scrolls in the next frame.
            await afterTwoFrames(page);
            const place = await page.evaluate(() => scrollY);
            expect(place, what).toBe(0);
        };
        await page.evaluate(() => scrollTo(0, 0));

        await remove.first().click();
        await expect(chips(page)).toHaveCount(2);
        await pageStays("after ×");
        await page.keyboard.press("Tab");
        await pageStays("after Tab");
        await clear(page).click();
        await expect(chips(page)).toHaveCount(0);
        await pageStays("after Clear");
    });
}

test("after a ×, the next × is in view on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await openWeek(page);
    for (const time of ["07:00", "09:00", "11:00", "13:00", "15:00"]) {
        await inWeek(page, monday, time).click();
    }

    await chips(page).first().getByRole("button").click();

    const next = chips(page).first().getByRole("button");
    await expect(next).toBeFocused();
    const row = (await page
        .getByRole("list", { name: "Your picks" })
        .boundingBox())!;
    const box = (await next.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(row.x - 0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(row.x + row.width + 0.5);
});

test("the keyboard's ring on the × is dark, and inside the pick", async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await openWeek(page);
    await inWeek(page, tuesday, "09:00").click();
    const remove = chips(page).getByRole("button");

    await page.keyboard.press("Tab");
    await remove.focus();

    await expect(remove).toHaveCSS("outline-style", "solid");
    await expect(remove).toHaveCSS("outline-color", "rgb(21, 23, 26)");
    await expect(remove).toHaveCSS("outline-offset", "-4px");
});

test("a pick in one view shows in the other", async ({ page }) => {
    await openWeek(page);
    await inWeek(page, tuesday, "09:00").click();

    await page.getByRole("button", { name: "Open Tue 22" }).click();
    await expect(inDay(page, "2b", "09:00")).toHaveCSS(
        "background-color",
        "rgb(255, 210, 63)",
    );
    await inDay(page, "4a", "11:00").click();

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(inWeek(page, tuesday, "09:00")).toHaveText("2b");
    await expect(inWeek(page, tuesday, "11:00")).toHaveText("4a");
});

// Spec section 6.6.
test("the same 3 hours on two targets show the warning, and Book stays on", async ({
    page,
}) => {
    await openWeek(page);
    await page.getByRole("button", { name: "Open Tue 22" }).click();

    for (const target of ["3a", "3b"]) {
        for (const time of ["11:00", "12:00", "13:00"]) {
            await inDay(page, target, time).click();
        }
    }

    await expect(barStatus(page)).toHaveText(
        "Tuesday 22 December has more than 3 hours at a time, counting all targets. The club asks for 3-hour blocks. You can still book.",
    );
    await expect(
        page.getByRole("button", { name: "Book 6 hours" }),
    ).toBeEnabled();
});

// Each scene of picks, made in day view because every half-target can be picked there.
const scenes = {
    "one pick": { "2a": ["17:00"] },
    "more than 3 hours": { "2a": ["17:00", "18:00", "19:00", "20:00"] },
    "many picks": {
        "1a": ["08:00", "10:00", "12:00"],
        "4b": ["07:00", "09:00", "14:00"],
    },
};

for (const colorScheme of themes) {
    test.describe(`in ${colorScheme} mode`, () => {
        test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

        for (const [name, picks] of Object.entries(scenes)) {
            for (const view of ["Day", "Week"]) {
                test(`${name} in ${view} view: no fault in the layout or the accessibility`, async ({
                    page,
                }) => {
                    await openWeek(page);
                    await page
                        .getByRole("button", { name: "Open Tue 22" })
                        .click();
                    for (const [target, times] of Object.entries(picks)) {
                        for (const time of times) {
                            await inDay(page, target, time).click();
                        }
                    }
                    await page
                        .getByRole("button", { name: view, exact: true })
                        .click();
                    await page.evaluate(() => document.fonts.ready);

                    for (const width of widths) {
                        await page.setViewportSize({ width, height: 900 });
                        expect
                            .soft(
                                await findLayoutFaults(page),
                                `at ${width} px`,
                            )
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
        }
    });
}

test("the warning is under the Book button, and takes no room when there is none", async ({
    page,
}) => {
    await openWeek(page);
    const boxOf = async (locator: Locator) => (await locator.boundingBox())!;
    const bar = page.getByRole("contentinfo");
    const book = bar.getByRole("button", { name: /^Book/ });
    const warning = barStatus(page);
    await inWeek(page, tuesday, "07:00").click();

    for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const barBox = await boxOf(bar);
        const bookBox = await boxOf(book);
        // Only the bar's own padding of 12 px.
        expect(barBox.y + barBox.height).toBeCloseTo(
            bookBox.y + bookBox.height + 12,
            0,
        );
    }

    for (const time of ["08:00", "09:00", "10:00"]) {
        await inWeek(page, tuesday, time).click();
    }
    for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const bookBox = await boxOf(book);
        const warningBox = await boxOf(warning);
        expect(warningBox.y).toBeGreaterThan(bookBox.y + bookBox.height);
    }
});

test("the names of several picks fit in one hour of the week", async ({
    page,
}) => {
    await openWeek(page);
    await page.getByRole("button", { name: "Open Tue 22" }).click();
    const all = ["1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b"];
    const counts = { "08:00": 2, "09:00": 3, "10:00": 8 };
    for (const [time, count] of Object.entries(counts)) {
        for (const target of all.slice(0, count)) {
            await inDay(page, target, time).click();
        }
    }
    await page.getByRole("button", { name: "Week", exact: true }).click();

    for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        for (const time of Object.keys(counts)) {
            const fits = await inWeek(page, tuesday, time).evaluate(
                (hour) =>
                    hour.scrollWidth <= hour.clientWidth &&
                    hour.scrollHeight <= hour.clientHeight,
            );
            expect.soft(fits, `${time} at ${width} px`).toBe(true);
        }
    }
});

for (const width of [375, 600]) {
    test(`the Book bar with the warning does not cover the keyboard's hour at ${width} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 600 });
        await openWeek(page);
        for (const time of ["07:00", "08:00", "09:00", "10:00"]) {
            await inWeek(page, wednesday, time).click();
        }
        await expect(barStatus(page)).toContainText(
            "Wednesday 23 December has more than 3 hours at a time, counting all targets.",
        );
        const bookBar = page.getByRole("contentinfo");
        // A scrollbar of 17px under many picks, as on a Windows computer.
        await page
            .getByRole("list", { name: "Your picks" })
            .evaluate((row) => (row.style.paddingBottom = "19px"));
        const covered: string[] = [];

        // Down the free hours of the week, from the top of the screen.
        await inWeek(page, tuesday, "11:00").focus();
        for (let presses = 0; presses < 7 * 8; presses++) {
            await page.keyboard.press("Tab");
            // WebKit scrolls in the next frame.
            await afterTwoFrames(page);
            const hour = page.locator(":focus");
            const box = (await hour.boundingBox())!;
            const bar = (await bookBar.boundingBox())!;
            // The ring is 5 px. Half a pixel, because browsers round positions.
            if (box.y + box.height + 5 > bar.y + 0.5) {
                covered.push((await hour.getAttribute("aria-label")) ?? "");
            }
        }

        expect(covered).toEqual([]);
    });
}
