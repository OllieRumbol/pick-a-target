// The whole way through with the keyboard only: pick, book and close (plan test 24).

import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { fakeApi, robin } from "./fakeApi.ts";
import { expect, test } from "./pageTest.ts";
import { barStatus, weekIsShown } from "./weekStates.ts";

const focused = (page: Page) => page.locator(":focus");

const hasFocus = (target: Locator) =>
    target.evaluate((element) => element === document.activeElement);

// Presses Tab until the focus is there, as an archer does.
async function tabTo(page: Page, target: Locator) {
    // More than there are controls on the page.
    for (let presses = 0; presses < 250; presses++) {
        await page.keyboard.press("Tab");
        if (await hasFocus(target)) {
            return;
        }
    }
    throw new Error(`Tab does not reach ${target.toString()}`);
}

async function expectNoFault(page: Page) {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
}

test("the keyboard alone picks in both views, books and closes", async ({
    page,
}) => {
    const api = await fakeApi(page);
    await page.goto("/");
    await weekIsShown(page);

    await tabTo(page, page.getByLabel("First name"));
    await page.keyboard.type(robin.firstName);
    await page.keyboard.press("Tab");
    await page.keyboard.type(robin.lastName);
    await page.keyboard.press("Tab");
    await page.keyboard.type(robin.email);

    // One hour in week view.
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

    // One hour in day view, on an exact half-target. Back to the top of the week first.
    const openTuesday = page.getByRole("button", { name: "Open Tue 22" });
    while (!(await hasFocus(openTuesday))) {
        await page.keyboard.press("Shift+Tab");
    }
    await page.keyboard.press("Enter");
    await tabTo(
        page,
        page.getByRole("button", {
            name: "Target 4a, Tuesday 22 December, 09:00",
        }),
    );
    await expect(focused(page)).toHaveAccessibleName(
        "Target 4a, Tuesday 22 December, 09:00, free",
    );
    await page.keyboard.press("Enter");
    await expect(focused(page)).toHaveAccessibleName(
        "Target 4a, Tuesday 22 December, 09:00, your pick",
    );
    await expectNoFault(page);

    await tabTo(page, page.getByRole("button", { name: "Book 2 hours" }));
    await page.keyboard.press("Enter");

    await expect(page.getByRole("dialog")).toContainText("You’re booked");
    await expect(
        page.getByRole("dialog").getByRole("button", { name: "Done" }),
    ).toBeFocused();
    expect(api.sent).toEqual(["2026-12-22 9 4a", "2026-12-22 17 1a"]);
    await expectNoFault(page);

    await page.keyboard.press("Enter");

    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(barStatus(page)).toBeFocused();
    await weekIsShown(page);
    await expect(
        page.getByRole("button", {
            name: "Target 4a, Tuesday 22 December, 09:00",
        }),
    ).toHaveAccessibleName("Target 4a, Tuesday 22 December, 09:00, booked");
    await expectNoFault(page);
});

test("a screen reader hears why an hour cannot be picked", async ({ page }) => {
    await page.goto("/");
    await weekIsShown(page);

    for (const name of [
        "Sunday 20 December, 19:00, past",
        "Thursday 24 December, 18:00, full",
    ]) {
        await expect(
            page.getByRole("button", { name, exact: true }),
        ).toBeDisabled();
    }
});
