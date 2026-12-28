// The states of the page, and how a browser test gets there. For the tests of both views.

import type { Page } from "@playwright/test";
import { exampleWeek } from "../src/test/exampleWeek.ts";
import { expect } from "./pageTest.ts";

export const widths = [360, 375, 600, 840, 1024, 1280, 1600];
export const themes = ["light", "dark"] as const;

const oneDayMissing = exampleWeek.map((day) =>
    day.date === "2026-12-23"
        ? { date: day.date, loaded: false, free: null }
        : day,
);

export async function answerWeek(page: Page, days: unknown = exampleWeek) {
    await page.route("/api/week", (route) => route.fulfill({ json: { days } }));
}

async function failWeek(page: Page) {
    await page.route("/api/week", (route) =>
        route.fulfill({ status: 500, json: {} }),
    );
}

// The message in the Book bar.
export const barStatus = (page: Page) =>
    page.getByRole("contentinfo").getByRole("status");

// An hour at the side of the grid, and not in the list of a time field.
export const hourText = (page: Page, time: string) =>
    page.getByText(time).and(page.locator(":not(option)"));

export async function weekIsShown(page: Page) {
    await expect(barStatus(page)).toHaveText("Pick the hours you want.");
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
export const states = {
    loading: async (page: Page) => {
        // The test answers nothing, so the page keeps loading.
        await page.route("/api/week", () => {});
        await page.goto("/");
        await expect(barStatus(page)).toHaveText(
            "Loading this week’s bookings…",
        );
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
