// From picking to the pop-up, and back to the page (plan tests 17, 18, 19, 20, 22 and 32), and
// the layout of the pop-up (plan test 25).

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { exampleWeek } from "../src/test/exampleWeek.ts";
import { findLayoutFaults } from "./layoutFaults.ts";
import { expect, test } from "./pageTest.ts";
import {
    barStatus,
    comeBack,
    readFocusedHour,
    themes,
    weekIsShown,
    widths,
} from "./weekStates.ts";

const robin = {
    firstName: "Robin",
    lastName: "Sample",
    email: "robin@example.com",
};

type Sent = typeof robin & { date: string; hour: number; target: string };
type Answer = { status?: number; json: object } | "lost" | "none";

// Answers as the API does: a booked hour is not free in the next read.
async function fakeApi(page: Page) {
    const api = {
        sent: [] as string[],
        archers: [] as (typeof robin)[],
        reads: [] as string[],
        // By the hour, such as "2026-12-22 18 2a". Without an entry the hour is booked.
        answers: {} as Record<string, Answer>,
        booked: new Set<string>(),
        days: exampleWeek,
    };

    await page.route(/\/api\/week/, (route) => {
        api.reads.push(new URL(route.request().url()).search);
        const days = api.days.map((day) => ({
            ...day,
            free:
                day.free &&
                Object.fromEntries(
                    Object.entries(day.free).map(([target, hours]) => [
                        target,
                        hours.filter(
                            (hour) =>
                                !api.booked.has(
                                    `${day.date} ${hour} ${target}`,
                                ),
                        ),
                    ]),
                ),
        }));
        return route.fulfill({ json: { days } });
    });
    await page.route("/api/bookings", (route) => {
        const { date, hour, target, ...archer } = route
            .request()
            .postDataJSON() as Sent;
        const name = `${date} ${hour} ${target}`;
        api.sent.push(name);
        api.archers.push(archer);

        const answer = api.answers[name] ?? { json: { outcome: "booked" } };
        if (answer === "none") {
            return;
        }
        if (answer === "lost") {
            return route.abort("internetdisconnected");
        }
        api.booked.add(name);
        return route.fulfill(answer);
    });

    return api;
}

const popUp = (page: Page) => page.getByRole("dialog");
const rows = (page: Page) => popUp(page).getByRole("listitem");
const title = (page: Page) => popUp(page).getByRole("heading");
const done = (page: Page) => popUp(page).getByRole("button", { name: "Done" });
const book = (page: Page) =>
    page.getByRole("contentinfo").getByRole("button", { name: /^Book/ });
const chips = (page: Page) =>
    page.getByRole("contentinfo").getByRole("listitem");

async function openPage(page: Page) {
    await page.goto("/");
    await weekIsShown(page);
    await page.getByLabel("Your target").selectOption("2b");
}

async function fillIn(page: Page, details = robin) {
    await page.getByLabel("First name").fill(details.firstName);
    await page.getByLabel("Last name").fill(details.lastName);
    await page.getByLabel("Email").fill(details.email);
}

async function add(page: Page, days: string[], from: string, to: string) {
    const card = page.getByRole("region", {
        name: "Add hours by day and time",
    });
    for (const day of days) {
        await card.getByRole("button", { name: day }).click();
    }
    await card.getByLabel("From").selectOption(from);
    await card.getByLabel("to", { exact: true }).selectOption(to);
    await card.getByRole("button", { name: "Add these hours" }).click();
}

// The 6 hours of the first two rows in spec section 6.6.
async function addSixHours(page: Page) {
    await add(page, ["Tue 22", "Thu 24"], "17:00", "20:00");
    await add(page, ["Sat 26", "Sun 27"], "19:00", "20:00");
}

const sixHours = [
    "2026-12-22 17 2a",
    "2026-12-22 18 2a",
    "2026-12-22 19 2a",
    "2026-12-24 17 1b",
    "2026-12-26 19 1a",
    "2026-12-27 19 2b",
];

// Plan test 17. The picking and the warnings of these examples are in addHours.spec.ts.
test.describe("the worked examples", () => {
    test("6 hours are booked, one result for each, and show as booked", async ({
        page,
    }) => {
        const api = await fakeApi(page);
        await openPage(page);
        await fillIn(page);
        await addSixHours(page);

        await book(page).click();

        await expect(title(page)).toHaveText(/You’re booked$/);
        await expect(rows(page)).toHaveText([
            "Tue 22 Dec, 2a, 17:00Booked",
            "Tue 22 Dec, 2a, 18:00Booked",
            "Tue 22 Dec, 2a, 19:00Booked",
            "Thu 24 Dec, 1b, 17:00Booked",
            "Sat 26 Dec, 1a, 19:00Booked",
            "Sun 27 Dec, 2b, 19:00Booked",
        ]);
        expect(api.sent).toEqual(sixHours);
        expect(api.archers).toEqual(sixHours.map(() => robin));
        await expect(done(page)).toBeFocused();

        await done(page).click();

        await expect(popUp(page)).toBeHidden();
        await expect(chips(page)).toHaveCount(0);
        await weekIsShown(page);
        await expect(
            page.getByRole("button", {
                name: "Tuesday 22 December, 18:00, free targets 3a, 4a, 4b",
            }),
        ).toBeVisible();
        expect(api.reads).toEqual([
            "",
            "?fresh=2026-12-22,2026-12-24,2026-12-26,2026-12-27",
        ]);
    });

    test("with no email, nothing is booked and the field is marked", async ({
        page,
    }) => {
        const api = await fakeApi(page);
        await openPage(page);
        await fillIn(page, { ...robin, email: "" });
        await add(page, ["Tue 22"], "17:00", "18:00");

        await book(page).click();

        await expect(barStatus(page)).toHaveText(
            "Add your email address at the top, then press Book again.",
        );
        const email = page.getByLabel("Email");
        await expect(email).toHaveAttribute("aria-invalid", "true");
        await expect(email).toBeFocused();
        await expect(email).toBeInViewport({ ratio: 1 });
        expect(api.sent).toEqual([]);

        await email.fill(robin.email);
        await expect(barStatus(page)).toBeEmpty();
        await book(page).click();
        await expect(title(page)).toHaveText(/You’re booked$/);
    });

    test("someone took Tue 18:00 first, and the other 5 are booked", async ({
        page,
    }) => {
        const api = await fakeApi(page);
        api.answers["2026-12-22 18 2a"] = { json: { outcome: "taken" } };
        await openPage(page);
        await fillIn(page);
        await addSixHours(page);

        await book(page).click();

        await expect(title(page)).toHaveText("5 of 6 hours booked");
        await expect(rows(page).nth(1)).toHaveText(
            "Tue 22 Dec, 2a, 18:00Taken",
        );
        expect(api.sent).toEqual(sixHours);
    });

    test("4 hours in a row show the warning, and are all booked", async ({
        page,
    }) => {
        const api = await fakeApi(page);
        await openPage(page);
        await fillIn(page);
        await add(page, ["Tue 22"], "17:00", "21:00");
        await expect(barStatus(page)).toContainText("more than 3 hours");

        await book(page).click();

        await expect(title(page)).toHaveText(/You’re booked$/);
        expect(api.sent).toHaveLength(4);
    });

    test("3 hours on both 3a and 3b show the warning, and are all booked", async ({
        page,
    }) => {
        const api = await fakeApi(page);
        await openPage(page);
        await fillIn(page);
        await page.getByRole("button", { name: "Open Tue 22" }).click();
        for (const time of ["11:00", "12:00", "13:00"]) {
            for (const target of ["3a", "3b"]) {
                await page
                    .getByRole("button", {
                        name: `Target ${target}, Tuesday 22 December, ${time}, free`,
                    })
                    .click();
            }
        }
        await expect(barStatus(page)).toContainText("more than 3 hours");

        await book(page).click();

        await expect(title(page)).toHaveText(/You’re booked$/);
        expect(api.sent).toEqual([
            "2026-12-22 11 3a",
            "2026-12-22 11 3b",
            "2026-12-22 12 3a",
            "2026-12-22 12 3b",
            "2026-12-22 13 3a",
            "2026-12-22 13 3b",
        ]);
    });
});

// Plan test 18.
test("a double press sends each hour once, and Esc does not stop the booking", async ({
    page,
}) => {
    const api = await fakeApi(page);
    api.answers["2026-12-22 18 2a"] = "none";
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22"], "17:00", "20:00");

    // Also while the pop-up opens, so not with a check that the button can be pressed.
    await book(page).evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
    });
    await expect(rows(page)).toHaveText([
        "Tue 22 Dec, 2a, 17:00Booked",
        "Tue 22 Dec, 2a, 18:00Booking…",
        "Tue 22 Dec, 2a, 19:00Waiting",
    ]);

    // Chrome closes a pop-up on the second Esc when only the event says no.
    for (let press = 0; press < 3; press++) {
        await page.keyboard.press("Escape");
    }
    // An older browser closes it all the same, and then it opens again.
    await popUp(page).evaluate((dialog: HTMLDialogElement) => dialog.close());

    await expect(title(page)).toHaveText("Booking 3 hours");
    await expect(done(page)).toBeHidden();
    // One at a time, so the third hour waits for the second.
    expect(api.sent).toEqual(["2026-12-22 17 2a", "2026-12-22 18 2a"]);
});

test("Esc after the last answer does the same as Done", async ({ page }) => {
    const api = await fakeApi(page);
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22"], "17:00", "18:00");
    await book(page).click();
    await expect(done(page)).toBeFocused();

    await page.keyboard.press("Escape");

    await expect(popUp(page)).toBeHidden();
    await expect(chips(page)).toHaveCount(0);
    await expect.poll(() => api.reads).toEqual(["", "?fresh=2026-12-22"]);
});

// Plan test 19.
test("a lost connection shows Check email, and nothing is sent again", async ({
    page,
    context,
}) => {
    const api = await fakeApi(page);
    api.answers["2026-12-22 18 2a"] = "lost";
    api.answers["2026-12-22 19 2a"] = "lost";
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22"], "17:00", "20:00");

    await book(page).click();

    await expect(title(page)).toHaveText("1 of 3 hours booked");
    await expect(rows(page)).toHaveText([
        "Tue 22 Dec, 2a, 17:00Booked",
        "Tue 22 Dec, 2a, 18:00Check email",
        "Tue 22 Dec, 2a, 19:00Check email",
    ]);

    // Not before the results: in Firefox no hour books then, whatever the fake API answers.
    await context.setOffline(true);
    api.answers = {};
    await page.clock.setFixedTime(new Date("2026-12-20T19:32:00Z"));
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));

    // The page has seen the connection, because it reads the week again.
    await expect.poll(() => api.reads.length).toBeGreaterThan(1);
    await done(page).click();
    await weekIsShown(page);
    expect(api.sent).toEqual([
        "2026-12-22 17 2a",
        "2026-12-22 18 2a",
        "2026-12-22 19 2a",
    ]);
});

// Plan test 20.
test("after midnight the page shows the new day, and names the picks that went", async ({
    page,
}) => {
    const api = await fakeApi(page);
    await openPage(page);
    await add(page, ["Sun 20"], "21:00", "22:00");
    await add(page, ["Tue 22"], "17:00", "19:00");
    api.booked.add("2026-12-22 18 2a");
    const newDay = exampleWeek[1].free;
    api.days = [
        ...exampleWeek.slice(1),
        { date: "2026-12-28", loaded: true, free: newDay! },
    ];

    await page.clock.setFixedTime(new Date("2026-12-21T07:30:00Z"));
    await comeBack(page);

    await expect(
        page.getByRole("heading", { name: "21 to 28 December" }),
    ).toBeVisible();
    await expect(barStatus(page)).toHaveText(
        "Tue 22, 2a, 18:00 has just been booked, so it is no longer in your picks. Sun 20, 2b, 21:00 has started, so it is no longer in your picks.",
    );
    await expect(chips(page)).toHaveText([/^Tue 22, 2a, 17:00 to 18:00/]);
});

// Plan test 22.
test("the details are saved after a booking, and fill in next time", async ({
    page,
}) => {
    await fakeApi(page);
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22"], "17:00", "18:00");
    await expect(page.getByRole("button", { name: "Forget me" })).toBeHidden();
    await book(page).click();
    await done(page).click();
    await weekIsShown(page);

    await page.reload();

    await weekIsShown(page);
    await expect(page.getByLabel("First name")).toHaveValue("Robin");
    await expect(page.getByLabel("Last name")).toHaveValue("Sample");
    await expect(page.getByLabel("Email")).toHaveValue("robin@example.com");
    await expect(page.getByLabel("Your target")).toHaveValue("2b");
    await expect(page.getByRole("button", { name: "Forget me" })).toBeVisible();
});

test("a booking works when the browser refuses to save", async ({ page }) => {
    const api = await fakeApi(page);
    await page.addInitScript(() => {
        Object.defineProperty(window, "localStorage", {
            get() {
                throw new DOMException("Access is denied.", "SecurityError");
            },
        });
    });
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22"], "17:00", "18:00");

    await book(page).click();
    await done(page).click();

    await weekIsShown(page);
    await expect(page.getByRole("button", { name: "Forget me" })).toBeHidden();
    expect(api.sent).toEqual(["2026-12-22 17 1a"]);
});

// Plan test 32.
test("an hour that has started has its own words, and a name stops at 50", async ({
    page,
}) => {
    const api = await fakeApi(page);
    api.answers["2026-12-22 17 1a"] = {
        status: 400,
        json: { reason: "started" },
    };
    await openPage(page);
    await fillIn(page, { ...robin, firstName: "" });
    await page.getByLabel("First name").focus();
    await page.keyboard.type("a".repeat(51));
    await expect(page.getByLabel("First name")).toHaveValue("a".repeat(50));
    await add(page, ["Tue 22"], "17:00", "18:00");

    await book(page).click();

    await expect(title(page)).toHaveText("Nothing was booked");
    await expect(popUp(page)).toContainText(
        "Not booked: that hour has already started.",
    );
});

test("a long list follows the hour that is booking, and the page stays", async ({
    page,
}) => {
    const api = await fakeApi(page);
    api.answers["2026-12-23 22 3a"] = "none";
    await page.setViewportSize({ width: 375, height: 667 });
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22", "Wed 23"], "07:00", "23:00");
    const scrollBefore = await page.evaluate(() => scrollY);

    await book(page).click();

    const last = rows(page).last();
    await expect(last).toHaveText(/Booking…$/);
    // Browsers round a scroll to one pixel.
    await expect(last).toBeInViewport({ ratio: 0.95 });
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    // The title and the note stay on the screen.
    await expect(title(page)).toBeInViewport({ ratio: 1 });
    await expect(popUp(page).getByText(/^Keep this page open/)).toBeInViewport({
        ratio: 1,
    });
});

test("the end of a long list shows the hour that failed, on a small screen", async ({
    page,
}) => {
    const api = await fakeApi(page);
    Object.assign(api.answers, {
        "2026-12-22 10 1a": { json: { outcome: "taken" } },
        "2026-12-22 12 1a": { json: { outcome: "notBooked" } },
        "2026-12-22 13 1a": { json: { outcome: "notKnown" } },
    });
    // A small phone, with the bars of its browser.
    await page.setViewportSize({ width: 375, height: 553 });
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22", "Wed 23"], "09:00", "17:00");

    await book(page).click();

    await expect(done(page)).toBeFocused();
    await expect(
        rows(page).filter({ hasText: "Taken" }).first(),
    ).toBeInViewport({ ratio: 0.95 });
    await expect(title(page)).toBeInViewport({ ratio: 1 });
    await expect(done(page)).toBeInViewport({ ratio: 1 });
});

test("the end of a long list goes back to the top when all is booked", async ({
    page,
}) => {
    await fakeApi(page);
    // A phone on its side.
    await page.setViewportSize({ width: 667, height: 375 });
    await openPage(page);
    await fillIn(page);
    await add(page, ["Tue 22", "Wed 23"], "09:00", "17:00");

    await book(page).click();

    await expect(done(page)).toBeFocused();
    await expect(rows(page).first()).toBeInViewport({ ratio: 0.95 });
    await expect(title(page)).toBeInViewport({ ratio: 1 });
    await expect(done(page)).toBeInViewport({ ratio: 1 });
});

const looks: Record<string, (page: Page) => Promise<void>> = {
    "missing details": async (page) => {
        await fakeApi(page);
        await openPage(page);
        await addSixHours(page);
        await book(page).click();
        await expect(barStatus(page)).toContainText("then press Book again.");
    },
    booking: async (page) => {
        const api = await fakeApi(page);
        api.answers["2026-12-24 17 1b"] = "none";
        await openPage(page);
        await fillIn(page);
        await addSixHours(page);
        await book(page).click();
        await expect(rows(page).nth(3)).toContainText("Booking…");
    },
    booked: async (page) => {
        await fakeApi(page);
        await openPage(page);
        await fillIn(page);
        await addSixHours(page);
        await book(page).click();
        await expect(done(page)).toBeVisible();
    },
    "every kind of result": async (page) => {
        const api = await fakeApi(page);
        Object.assign(api.answers, {
            "2026-12-22 18 2a": { json: { outcome: "taken" } },
            "2026-12-22 19 2a": { json: { outcome: "notBooked" } },
            "2026-12-24 17 1b": { json: { outcome: "notKnown" } },
            "2026-12-26 19 1a": { status: 429, json: {} },
            "2026-12-27 19 2b": { status: 400, json: { reason: "started" } },
        });
        await openPage(page);
        await fillIn(page);
        await addSixHours(page);
        await book(page).click();
        await expect(title(page)).toHaveText("1 of 6 hours booked");
    },
    "the longest name": async (page) => {
        await fakeApi(page);
        await openPage(page);
        await fillIn(page, { ...robin, firstName: "m".repeat(50) });
        await addSixHours(page);
        await book(page).click();
        await expect(done(page)).toBeVisible();
    },
    "picks that have gone": async (page) => {
        await losePicks(page);
    },
};

// 6 picks were booked by others and 2 have started. One pick is left.
async function losePicks(page: Page) {
    const api = await fakeApi(page);
    await openPage(page);
    await add(page, ["Sun 20"], "20:00", "22:00");
    await add(page, ["Tue 22"], "07:00", "13:00");
    await add(page, ["Sat 26"], "19:00", "20:00");
    for (const hour of [7, 8, 9, 10, 11, 12]) {
        api.booked.add(`2026-12-22 ${hour} 1a`);
        api.booked.add(`2026-12-22 ${hour} 2b`);
    }
    await page.clock.setFixedTime(new Date("2026-12-20T21:05:00Z"));
    await comeBack(page);
    await expect(barStatus(page)).toHaveText(
        /^6 hours have just been booked.* 2 hours have started/,
    );
}

for (const width of [375, 600]) {
    test(`the names of the picks that have gone do not cover the keyboard's hour at ${width} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 600 });
        await losePicks(page);
        const bookBar = await page.getByRole("contentinfo").elementHandle();
        const heading = page.getByRole("button", { name: "Open Tue 22" });
        const covered: (string | null)[] = [];

        // Down the free hours of the week.
        await page
            .getByRole("button", { name: "Tuesday 22 December, 07:00, free" })
            .focus();
        for (let presses = 0; presses < 7 * 8; presses++) {
            await page.keyboard.press("Tab");
            const hour = await readFocusedHour(heading, bookBar);
            if (hour.isCovered) {
                covered.push(hour.name);
            }
        }

        expect(covered).toEqual([]);
    });
}

for (const colorScheme of themes) {
    test.describe(`in ${colorScheme} mode`, () => {
        test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

        for (const [name, open] of Object.entries(looks)) {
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
