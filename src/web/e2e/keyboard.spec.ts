// The whole way through with the keyboard only: pick, book and close (plan test 24).

import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { fakeApi, robin } from "./fakeApi.ts";
import { expect, test } from "./pageTest.ts";
import { barStatus, weekIsShown } from "./weekStates.ts";

const focused = (page: Page) => page.locator(":focus");

// Presses Tab until the focus is there, as an archer does.
async function tabTo(page: Page, target: Locator) {
    // Found once, because a search of the page after each press is slow in WebKit.
    const element = await target.elementHandle();

    // More than there are controls on the page.
    for (let presses = 0; presses < 250; presses++) {
        await page.keyboard.press("Tab");
        if (await element.evaluate((el) => el === document.activeElement)) {
            return;
        }
    }
    throw new Error(`Tab does not reach ${target.toString()}`);
}

async function expectNoFault(page: Page) {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
}

test("the keyboard alone picks, books and closes", async ({ page }) => {
    // In WebKit the many key presses and the two axe checks take half of the normal time limit.
    test.slow();
    const api = await fakeApi(page);
    await page.goto("/");
    await weekIsShown(page);

    await tabTo(page, page.getByLabel("First name"));
    await page.keyboard.type(robin.firstName);
    await page.keyboard.press("Tab");
    await page.keyboard.type(robin.lastName);
    await page.keyboard.press("Tab");
    await page.keyboard.type(robin.email);

    await tabTo(
        page,
        page.getByRole("button", { name: "Tuesday 22 December, 17:00" }),
    );
    await expect(focused(page)).toHaveAccessibleName(
        "Tuesday 22 December, 17:00, free targets 1a, 2a, 3a, 4a, 4b",
    );
    await page.keyboard.press("Space");
    await expect(focused(page)).toHaveAccessibleName(
        "Tuesday 22 December, 17:00, your pick, target 1a",
    );
    await expectNoFault(page);

    await tabTo(page, page.getByRole("button", { name: "Book 1 hour" }));
    await page.keyboard.press("Enter");

    await expect(page.getByRole("dialog")).toContainText("You’re booked");
    await expect(
        page.getByRole("dialog").getByRole("button", { name: "Done" }),
    ).toBeFocused();
    expect(api.sent).toEqual(["2026-12-22 17 1a"]);
    await expectNoFault(page);

    await page.keyboard.press("Enter");

    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(barStatus(page)).toBeFocused();
    await weekIsShown(page);
    await expect(
        page.getByRole("button", { name: "Tuesday 22 December, 17:00" }),
    ).toHaveAccessibleName(
        "Tuesday 22 December, 17:00, free targets 2a, 3a, 4a, 4b",
    );
});

test("a screen reader hears what each kind of hour is", async ({ page }) => {
    await page.goto("/");
    await weekIsShown(page);
    const hour = (name: string) =>
        page.getByRole("button", { name, exact: true });

    await expect(hour("Sunday 20 December, 19:00, past")).toBeDisabled();
    await expect(hour("Thursday 24 December, 18:00, full")).toBeDisabled();

    await page.getByRole("button", { name: "Open Tue 22" }).click();

    await expect(
        hour("Target 1a, Tuesday 22 December, 18:00, booked"),
    ).toBeDisabled();
    await hour("Target 2a, Tuesday 22 December, 18:00, free").click();
    await expect(
        hour("Target 2a, Tuesday 22 December, 18:00, your pick"),
    ).toBeEnabled();
});
