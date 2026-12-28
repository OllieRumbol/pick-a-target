// "Add hours by day and time": the picking and the warning in the first six rows of spec
// section 6.6 (plan test 17), the card's layout (plan test 25), and the keyboard (plan test 24).

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { findLayoutFaults } from "./layoutFaults.ts";
import { expect, test } from "./pageTest.ts";
import { barStatus, themes, weekIsShown, widths } from "./weekStates.ts";

const allDays = [
    "Sun 20",
    "Mon 21",
    "Tue 22",
    "Wed 23",
    "Thu 24",
    "Fri 25",
    "Sat 26",
    "Sun 27",
];

const card = (page: Page) =>
    page.getByRole("region", { name: "Add hours by day and time" });

const addButton = (page: Page) =>
    card(page).getByRole("button", { name: "Add these hours" });

const message = (page: Page) => card(page).getByRole("status");

const chips = (page: Page) =>
    page.getByRole("contentinfo").getByRole("listitem");

const yourPicks = (page: Page) =>
    page.getByRole("button", { name: /your pick, target/ });

async function openWeek(page: Page, target = "2b") {
    await page.goto("/");
    await weekIsShown(page);
    await page.getByLabel("Your target").selectOption(target);
}

async function choose(page: Page, days: string[], from: string, to: string) {
    for (const day of days) {
        await card(page).getByRole("button", { name: day }).click();
    }
    await card(page).getByLabel("From").selectOption(from);
    await card(page).getByLabel("to", { exact: true }).selectOption(to);
}

async function add(page: Page, days: string[], from: string, to: string) {
    await choose(page, days, from, to);
    await addButton(page).click();
}

// On the screen, and not under the Book bar.
async function expectWholeMessage(page: Page) {
    // WebKit scrolls a frame later, so this looks until it is true.
    await expect(async () => {
        const text = (await message(page).boundingBox())!;
        const bar = (await page.getByRole("contentinfo").boundingBox())!;
        expect(text.y).toBeGreaterThanOrEqual(0);
        expect(text.y + text.height).toBeLessThanOrEqual(bar.y);
    }).toPass({ timeout: 2000 });
}

test.describe("the worked examples", () => {
    test("Tuesday and Thursday, 17:00 to 20:00, and then the same again", async ({
        page,
    }) => {
        await openWeek(page);

        await add(page, ["Tue 22", "Thu 24"], "17:00", "20:00");

        const picks = [
            /^Tue 22, 2a, 17:00 to 20:00/,
            /^Thu 24, 1b, 17:00 to 18:00/,
        ];
        await expect(message(page)).toHaveText(
            "Added 4 hours. Tue 22: on 2a, as 2b is booked. Thu 24: on 1b, as 2b is booked, 18:00 and 19:00 are full.",
        );
        await expect(chips(page)).toHaveText(picks);
        await expect(yourPicks(page)).toHaveCount(4);

        await add(page, ["Tue 22", "Thu 24"], "17:00", "20:00");

        await expect(message(page)).toContainText("Nothing added.");
        await expect(chips(page)).toHaveText(picks);
        await expect(yourPicks(page)).toHaveCount(4);
    });

    test("Saturday and Sunday, 19:00 to 20:00", async ({ page }) => {
        await openWeek(page);

        await add(page, ["Sat 26", "Sun 27"], "19:00", "20:00");

        await expect(message(page)).toHaveText(
            "Added 2 hours. Sat 26: on 1a, as 2b is booked.",
        );
        await expect(chips(page)).toHaveText([
            /^Sat 26, 1a, 19:00 to 20:00/,
            /^Sun 27, 2b, 19:00 to 20:00/,
        ]);
    });

    test("Any, Wednesday, 07:00 to 09:00, on one half-target", async ({
        page,
    }) => {
        await openWeek(page, "Any");

        await add(page, ["Wed 23"], "07:00", "09:00");

        await expect(message(page)).toHaveText("Added 2 hours.");
        await expect(chips(page)).toHaveText([
            /^Wed 23, [1-4][ab], 07:00 to 09:00/,
        ]);
    });

    test("four hours in a row show the warning, and Book stays on", async ({
        page,
    }) => {
        await openWeek(page);

        await add(page, ["Tue 22"], "17:00", "21:00");

        await expect(chips(page)).toHaveText([/^Tue 22, 2a, 17:00 to 21:00/]);
        await expect(barStatus(page)).toContainText(
            "Tuesday 22 December has more than 3 hours in a row.",
        );
        await expect(
            page.getByRole("button", { name: "Book 4 hours" }),
        ).toBeEnabled();
    });

    test("two blocks of three hours on one day show no warning", async ({
        page,
    }) => {
        await openWeek(page);

        await add(page, ["Tue 22"], "10:00", "13:00");
        await add(page, ["Tue 22"], "17:00", "20:00");

        await expect(yourPicks(page)).toHaveCount(6);
        await expect(barStatus(page)).toBeEmpty();
    });
});

for (const colorScheme of themes) {
    test(`in ${colorScheme} mode: no fault in the layout or the accessibility`, async ({
        page,
    }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await openWeek(page);
        // The longest message, and then days that are chosen for the next add.
        await add(page, allDays, "07:00", "23:00");
        await choose(page, ["Tue 22", "Thu 24"], "17:00", "20:00");
        await page.evaluate(() => document.fonts.ready);

        for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            expect
                .soft(await findLayoutFaults(page), `at ${width} px`)
                .toEqual([]);
        }
        for (const width of [375, 1280]) {
            await page.setViewportSize({ width, height: 900 });
            const { violations } = await new AxeBuilder({ page }).analyze();
            expect.soft(violations, `at ${width} px`).toEqual([]);
        }
    });
}

test("the fields and the button are where the design has them", async ({
    page,
}) => {
    await openWeek(page);
    const boxOf = async (name: "From" | "to" | "days" | "add" | "card") => {
        const parts = {
            From: card(page).getByLabel("From"),
            to: card(page).getByLabel("to", { exact: true }),
            days: card(page).getByRole("group", { name: "Days" }),
            add: addButton(page),
            card: card(page),
        };
        return (await parts[name].boundingBox())!;
    };

    for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        const [from, to, days, button, whole] = [
            await boxOf("From"),
            await boxOf("to"),
            await boxOf("days"),
            await boxOf("add"),
            await boxOf("card"),
        ];

        // High enough for a finger. Firefox gives 44.00000762939453 for 44.
        for (const part of [from, to, button]) {
            expect.soft(part.height, `at ${width} px`).toBeCloseTo(44, 1);
        }
        // From and to are always side by side.
        expect.soft(to.y, `at ${width} px`).toBeCloseTo(from.y, 0);
        if (width < 600) {
            // The button has its own row, as wide as the card less its padding.
            expect.soft(button.y).toBeGreaterThan(from.y + from.height);
            expect.soft(button.width).toBeCloseTo(whole.width - 2 * 12, 0);
        } else {
            expect.soft(button.y, `at ${width} px`).toBeCloseTo(from.y, 0);
        }
        // From 1024 px, the days and the times share one row.
        const isOneRow = from.y < days.y + days.height;
        expect.soft(isOneRow, `at ${width} px`).toBe(width >= 1024);
    }
});

for (const width of [375, 600]) {
    test(`a press just over the Book bar still shows the whole message at ${width} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await openWeek(page);
        await choose(page, allDays, "07:00", "23:00");
        await page.evaluate(() => window.scrollTo(0, 0));
        // A window that ends the page's own part just under the button.
        const button = (await addButton(page).boundingBox())!;
        const bar = (await page.getByRole("contentinfo").boundingBox())!;
        await page.setViewportSize({
            width,
            height: Math.ceil(button.y + button.height + 4 + bar.height),
        });

        // Playwright's own click can scroll the page first.
        await addButton(page).dispatchEvent("click");

        await expect(message(page)).toContainText("Added 111 hours.");
        await expectWholeMessage(page);
    });
}

test("the page stays where it is when the message is in view", async ({
    page,
}) => {
    // The Book bar is close under the message, but does not cover it.
    await page.setViewportSize({ width: 375, height: 667 });
    await openWeek(page);
    await choose(page, ["Tue 22", "Thu 24"], "17:00", "20:00");
    await page.evaluate(() => window.scrollTo(0, 0));

    // Playwright's own click can scroll the page first.
    await addButton(page).dispatchEvent("click");

    await expect(message(page)).toBeFocused();
    await expectWholeMessage(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

for (const width of [375, 1280]) {
    test(`the keyboard adds hours and lands on the whole message at ${width} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 600 });
        await openWeek(page);
        await choose(page, ["Tue 22"], "17:00", "20:00");
        await card(page).getByRole("button", { name: "Thu 24" }).focus();
        await page.keyboard.press("Space");
        await addButton(page).focus();

        await page.keyboard.press("Enter");

        await expect(message(page)).toBeFocused();
        await expect(message(page)).toContainText("Added 4 hours.");
        await expectWholeMessage(page);

        // The next Tab goes on to the grid.
        await page.keyboard.press("Tab");
        await expect(
            page.getByRole("button", { name: "Open Sun 20" }),
        ).toBeFocused();
    });
}
