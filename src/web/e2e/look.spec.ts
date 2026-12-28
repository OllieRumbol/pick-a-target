// The page frame against the design (design sections 8 and 9), on the built page with
// Azure's headers.

import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { findLayoutFaults } from "./layoutFaults.ts";
import { expect, test } from "./pageTest.ts";
import { weekIsShown } from "./weekStates.ts";

const widths = [360, 375, 600, 840, 1024, 1280, 1600];
const themes = ["light", "dark"] as const;

async function open(page: Page, width: number) {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() =>
        localStorage.setItem(
            "pick-a-target.details",
            JSON.stringify({
                firstName: "Robin",
                lastName: "Sample",
                email: "robin@example.com",
                target: "2b",
            }),
        ),
    );
    await page.goto("/");
    await expect(
        page.getByRole("heading", { name: "20 to 27 December" }),
    ).toBeVisible();
    // The heading also shows while the week loads.
    await weekIsShown(page);
    await page.evaluate(() => document.fonts.ready);
}

// In hundredths of a pixel, because Firefox gives 44.00000762939453 for a height of 44.
async function boxOf(locator: Locator) {
    const box = await locator.boundingBox();
    if (box === null) {
        throw new Error("The element is not on the page.");
    }

    const round = (value: number) => Math.round(value * 100) / 100;
    return {
        x: round(box.x),
        y: round(box.y),
        width: round(box.width),
        height: round(box.height),
    };
}

function colourOf(locator: Locator, property: "color" | "background-color") {
    return locator.evaluate(
        (element, name) => getComputedStyle(element).getPropertyValue(name),
        property,
    );
}

test("the browser tab has an icon", async ({ page }) => {
    await page.goto("/");
    const icon = page.locator('link[rel="icon"]');
    await expect(icon).toHaveAttribute("href", "/favicon.svg");

    // A missing file would get the page itself, as text/html.
    const response = await page.request.get("/favicon.svg");
    expect(response.headers()["content-type"]).toContain("image/svg+xml");
});

for (const colorScheme of themes) {
    test.describe(`in ${colorScheme} mode`, () => {
        test.use({ colorScheme });

        for (const width of widths) {
            test(`has no layout fault at ${width} px`, async ({ page }) => {
                await open(page, width);

                expect(await findLayoutFaults(page)).toEqual([]);
            });
        }

        for (const width of [375, 1280]) {
            test(`has no accessibility fault at ${width} px`, async ({
                page,
            }) => {
                await open(page, width);

                const { violations } = await new AxeBuilder({ page }).analyze();

                expect(violations).toEqual([]);
            });
        }
    });
}

test("the band, the card and the page change with light and dark", async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, 1280);
    const band = page.getByRole("banner");
    const card = page.locator("main section").first();

    expect(await colourOf(band, "background-color")).toBe("rgb(35, 67, 214)");
    expect(await colourOf(card, "background-color")).toBe("rgb(255, 255, 255)");
    const lightText = await colourOf(card, "color");

    await page.emulateMedia({ colorScheme: "dark" });

    // A deep cobalt band, and a near-black card with light text.
    expect(await colourOf(band, "background-color")).not.toBe(
        "rgb(35, 67, 214)",
    );
    expect(await colourOf(card, "background-color")).not.toBe(
        "rgb(255, 255, 255)",
    );
    expect(await colourOf(card, "color")).not.toBe(lightText);
});

// axe does not report text that has exactly the colour of its background.
test("the words on the band's controls can be read in light and dark", async ({
    page,
}) => {
    const dark = "rgb(20, 23, 27)";
    const white = "rgb(255, 255, 255)";
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, 1280);
    const chosen = page.getByRole("button", { name: "Week" });
    const field = page.getByLabel("First name");
    const target = page.getByLabel("Your target");

    for (const control of [chosen, field, target]) {
        await expect(control).toHaveCSS("background-color", white);
        await expect(control).toHaveCSS("color", dark);
    }

    await page.emulateMedia({ colorScheme: "dark" });

    // The chosen button stays white. The fields turn see-through, with white text.
    await expect(chosen).toHaveCSS("background-color", white);
    await expect(chosen).toHaveCSS("color", dark);
    for (const control of [field, target]) {
        await expect(control).toHaveCSS(
            "background-color",
            "rgba(255, 255, 255, 0.12)",
        );
        await expect(control).toHaveCSS("color", white);
    }
});

for (const colorScheme of themes) {
    test(`the keyboard ring shows on the band in ${colorScheme} mode`, async ({
        page,
    }) => {
        await page.emulateMedia({ colorScheme });
        await open(page, 1280);
        const onTheBand = [
            page.getByRole("button", { name: "Day", exact: true }),
            page.getByRole("button", { name: "Week", exact: true }),
            page.getByLabel("First name"),
            page.getByLabel("Last name"),
            page.getByLabel("Email"),
            page.getByLabel("Your target"),
        ];

        // `focus` from a script counts as the keyboard when nothing was clicked before.
        for (const control of onTheBand) {
            await control.focus();
            await expect(control).toHaveCSS("outline-style", "solid");
            await expect(control).toHaveCSS("outline-width", "3px");
            await expect(control).toHaveCSS(
                "outline-color",
                "rgb(255, 255, 255)",
            );
        }
    });
}

for (const width of [375, 1280]) {
    test(`the Book bar does not cover the control with the focus at ${width} px`, async ({
        page,
    }) => {
        await open(page, width);
        // A low screen, so that the page is long enough to scroll.
        await page.setViewportSize({ width, height: 600 });
        const forgetMe = page.getByRole("button", { name: "Forget me" });
        // Put the button behind the bar, at the bottom of the screen.
        await forgetMe.evaluate((button) =>
            scrollBy(0, button.getBoundingClientRect().bottom - innerHeight),
        );
        const bar = await boxOf(page.getByRole("contentinfo"));
        expect((await boxOf(forgetMe)).y).toBeGreaterThan(bar.y);

        await forgetMe.focus();

        // The ring adds 5 px.
        await expect
            .poll(async () => {
                const button = await boxOf(forgetMe);
                return button.y + button.height + 5;
            })
            .toBeLessThanOrEqual(bar.y);
    });
}

test("your details take two rows on a phone, with fields for a finger", async ({
    page,
}) => {
    await open(page, 375);
    const first = await boxOf(page.getByLabel("First name"));
    const last = await boxOf(page.getByLabel("Last name"));
    const email = await boxOf(page.getByLabel("Email"));
    const target = await boxOf(page.getByLabel("Your target"));

    expect(last.y).toBe(first.y);
    expect(email.y).toBeGreaterThan(first.y + first.height);
    expect(target.y).toBe(email.y);
    for (const field of [first, last, email, target]) {
        expect(field.height).toBe(44);
    }
});

test("your details take one row from 1024 px", async ({ page }) => {
    await open(page, 1024);
    const labels = ["First name", "Last name", "Email", "Your target"];
    const fields = await Promise.all(
        labels.map((label) => boxOf(page.getByLabel(label))),
    );

    for (const field of fields) {
        expect(field.y).toBe(fields[0].y);
        expect(field.height).toBe(42);
    }
});

test("the Book bar stays at the bottom of the screen", async ({ page }) => {
    await open(page, 375);
    const bar = page.getByRole("contentinfo");
    const isAtBottom = async () => {
        const box = await boxOf(bar);
        return Math.abs(box.y + box.height - 900) < 1;
    };

    expect(await isAtBottom()).toBe(true);

    await page.evaluate(() => scrollTo(0, 400));
    expect(await isAtBottom()).toBe(true);
    expect(
        (await boxOf(page.getByRole("button", { name: "Book" }))).height,
    ).toBe(50);
});

test("everything comes from the site itself, and the browser reports no fault", async ({
    page,
    baseURL,
}) => {
    const addresses: string[] = [];
    const messages: string[] = [];
    page.on("request", (request) => addresses.push(request.url()));
    page.on("console", (message) => messages.push(message.text()));
    page.on("pageerror", (error) => messages.push(error.message));

    await open(page, 1280);

    const fonts = addresses.filter((address) => address.endsWith(".woff2"));
    expect(fonts).toHaveLength(2);
    for (const address of addresses) {
        expect(new URL(address).origin).toBe(baseURL);
    }
    expect(
        await page.evaluate(() =>
            [...document.fonts].map((font) => [
                font.family.replaceAll('"', ""),
                font.status,
            ]),
        ),
    ).toEqual([
        ["Outfit Variable", "loaded"],
        ["Inter Variable", "loaded"],
    ]);
    expect(messages).toEqual([]);
});
