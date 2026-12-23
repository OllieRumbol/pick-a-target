// Plan test 22, except its part about saving after a booking, which T15 adds.

import type { Page } from "@playwright/test";
import { expect, test } from "./pageTest.ts";

const robin = {
    firstName: "Robin",
    lastName: "Sample",
    email: "robin@example.com",
    target: "2b",
};

const storageKey = "pick-a-target.details";

// Each test waits for the week. Then no read is still running when the page reloads or closes.
async function weekIsShown(page: Page) {
    await expect(
        page.getByRole("heading", { name: "20 to 27 December" }),
    ).toBeVisible();
}

// What the page saves after a booking (plan section 3.3).
async function openWithSavedDetails(page: Page) {
    await page.goto("/");
    await weekIsShown(page);
    await page.evaluate(([key, text]) => localStorage.setItem(key, text), [
        storageKey,
        JSON.stringify(robin),
    ] as const);
    await page.reload();
    await weekIsShown(page);
}

async function expectDetails(page: Page, details: typeof robin) {
    await expect(page.getByLabel("First name")).toHaveValue(details.firstName);
    await expect(page.getByLabel("Last name")).toHaveValue(details.lastName);
    await expect(page.getByLabel("Email")).toHaveValue(details.email);
    await expect(page.getByLabel("Your target")).toHaveValue(details.target);
}

const empty = { firstName: "", lastName: "", email: "", target: "Any" };

test("a first visit has empty details, and nothing to forget", async ({
    page,
}) => {
    await page.goto("/");
    await weekIsShown(page);

    await expectDetails(page, empty);
    await expect(page.getByRole("button", { name: "Forget me" })).toBeHidden();
});

test("saved details fill in on the next visit", async ({ page }) => {
    await openWithSavedDetails(page);

    await expectDetails(page, robin);
    await expect(
        page.getByText("Your details are saved on this device only."),
    ).toBeVisible();
});

test("Forget me clears the details from the page and the browser", async ({
    page,
}) => {
    await openWithSavedDetails(page);

    await page.getByRole("button", { name: "Forget me" }).click();

    await expectDetails(page, empty);
    await expect(page.getByRole("button", { name: "Forget me" })).toBeHidden();
    await expect(page.getByLabel("First name")).toBeFocused();
    expect(
        await page.evaluate((key) => localStorage.getItem(key), storageKey),
    ).toBeNull();

    await page.reload();
    await weekIsShown(page);
    await expectDetails(page, empty);
});

test("the page works when the browser refuses to save", async ({ page }) => {
    // As Chrome does when the archer blocks site data.
    await page.addInitScript(() => {
        Object.defineProperty(window, "localStorage", {
            get() {
                throw new DOMException("Access is denied.", "SecurityError");
            },
        });
    });

    await page.goto("/");

    await weekIsShown(page);
    await expectDetails(page, empty);
    await page.getByLabel("First name").fill("Robin");
    await expect(page.getByLabel("First name")).toHaveValue("Robin");
});
