// The call to book one hour, in the form in plan section 3.3.

import type { PickedHour } from "@/booking/hours";

export type Archer = { firstName: string; lastName: string; email: string };

// The API's outcomes, and the two refusals that have their own words in the pop-up.
const outcomes = ["booked", "taken", "notBooked", "notKnown"] as const;
type Outcome = (typeof outcomes)[number];
export type BookingResult = Outcome | "tooMany" | "started";

// Longer than Azure lets an API call run, so an answer is not missed.
export const bookingTimeoutMs = 60_000;

// Sends the hour once, and never again, because the first try may have worked (spec section
// 6.4 rule 3). So this never throws: without a clear answer, the result is not known.
export async function bookHour(
    pick: PickedHour,
    { firstName, lastName, email }: Archer,
): Promise<BookingResult> {
    const { date, hour, target } = pick;

    try {
        const response = await fetch("/api/bookings", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                date,
                hour,
                target,
                firstName,
                lastName,
                email,
            }),
            signal: AbortSignal.timeout(bookingTimeoutMs),
        });
        return await readResult(response);
    } catch (error) {
        // The page shows its own words. This keeps the cause.
        console.error(error);
        return "notKnown";
    }
}

async function readResult(response: Response): Promise<BookingResult> {
    // The status alone is enough for a refusal, so a body that cannot be read is not a problem.
    const body = (await response.json().catch(() => null)) as {
        outcome?: unknown;
        reason?: unknown;
    } | null;

    switch (response.status) {
        case 200:
            return (
                outcomes.find((outcome) => outcome === body?.outcome) ??
                "notKnown"
            );
        case 400:
            return body?.reason === "started" ? "started" : "notBooked";
        case 429:
            return "tooMany";
        default:
            return "notKnown";
    }
}
