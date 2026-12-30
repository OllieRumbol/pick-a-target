// The archer of the browser tests, and a fake API with the example week.

import type { Page } from "@playwright/test";
import { exampleWeek } from "../src/test/exampleWeek.ts";

export const robin = {
    firstName: "Robin",
    lastName: "Sample",
    email: "robin@example.com",
};

type Sent = typeof robin & { date: string; hour: number; target: string };
type Answer = { status?: number; json: object } | "lost" | "none";

// Answers as the API does: a booked hour is not free in the next read.
export async function fakeApi(page: Page) {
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

export async function fillIn(page: Page, details = robin) {
    await page.getByLabel("First name").fill(details.firstName);
    await page.getByLabel("Last name").fill(details.lastName);
    await page.getByLabel("Email").fill(details.email);
}
