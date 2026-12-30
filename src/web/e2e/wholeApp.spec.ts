// The built page, the real API and the fake Picktime together (plan test 27). Nothing in the
// browser is replaced, and the clock is the real one. playwright.config.ts starts all three.

import { expect, test, type Page } from "@playwright/test";
import { londonHour, weekFrom } from "../src/booking/londonTime.ts";
import { defaultPort, halfTargets } from "./fake-picktime.ts";
import { fillIn } from "./fakeApi.ts";
import { weekIsShown } from "./weekStates.ts";

// The browsers run at the same time and share one Picktime, so each books on its own day.
const daysAhead = { chromium: 1, firefox: 2, webkit: 3 };

// Such as "1a 07:00", for each hour that day view shows as free.
async function freeOnPage(page: Page) {
    const names = await page
        .getByRole("button", { name: /^Target .* free$/ })
        .evaluateAll((hours) =>
            hours.map((hour) => hour.getAttribute("aria-label")!),
        );
    return names
        .map((name) => name.split(", "))
        .map(([target, , time]) => `${target.replace("Target ", "")} ${time}`)
        .sort();
}

// The same from the fake Picktime itself, which has not been through the API.
async function freeOnPicktime(date: string) {
    const free = await Promise.all(
        halfTargets.map(async ({ id, name }) => {
            const day = date.replaceAll("-", "");
            const response = await fetch(
                `http://localhost:${defaultPort}/endpoint/1.0.0/ia/slots?schedulerId=${id}&dateAndTime=${day}0000`,
            );
            const { data } = (await response.json()) as { data: number[] };
            // Such as 202612221700.
            return data.map(
                (time) => `${name} ${String(time).slice(8, 10)}:00`,
            );
        }),
    );
    return free.flat().sort();
}

test("the page reads the week and books two hours through the real API", async ({
    page,
    browserName,
}) => {
    const date = weekFrom(londonHour(new Date()).date)[daysAhead[browserName]];
    const openDay = async () => {
        await page.goto("/");
        await weekIsShown(page);
        await page
            .getByRole("button", { name: /^Open / })
            .nth(daysAhead[browserName])
            .click();
    };
    const freeBefore = await freeOnPicktime(date);

    await openDay();

    expect(freeBefore.length).toBeGreaterThan(0);
    expect(await freeOnPage(page)).toEqual(freeBefore);

    const [first, second, ...others] = freeBefore;
    for (const [target, time] of [first, second].map((hour) =>
        hour.split(" "),
    )) {
        await page
            .getByRole("button", {
                name: new RegExp(`^Target ${target}, .*, ${time}, free$`),
            })
            .click();
    }
    await fillIn(page);
    await page.getByRole("button", { name: "Book 2 hours" }).click();

    const popUp = page.getByRole("dialog");
    await expect(popUp.getByRole("heading")).toHaveText(/You’re booked$/);
    await expect(popUp.getByRole("listitem")).toHaveText([
        /Booked$/,
        /Booked$/,
    ]);
    // A visit that ends before this read does leaves the API with the week from before.
    const readAfterBooking = page.waitForResponse(/\/api\/week\?fresh=/);
    await popUp.getByRole("button", { name: "Done" }).click();
    expect((await readAfterBooking).status()).toBe(200);
    expect(await freeOnPicktime(date)).toEqual(others);

    // A new visit gets the bookings from the API, and not from what the page remembers.
    await openDay();

    expect(await freeOnPage(page)).toEqual(others);
});
