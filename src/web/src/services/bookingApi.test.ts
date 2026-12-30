import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import type { PickedHour } from "@/booking/hours";
import { bookHour } from "./bookingApi";

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
});
afterAll(() => server.close());

const pick: PickedHour = { date: "2026-12-22", hour: 17, target: "2a" };
const robin = {
    firstName: "Robin",
    lastName: "Sample",
    email: "robin@example.com",
};

// Counts the calls, because an hour must never be sent twice.
function answer(respond: () => Response | Promise<Response>) {
    const bodies: unknown[] = [];
    server.use(
        http.post("/api/bookings", async ({ request }) => {
            bodies.push(await request.json());
            return respond();
        }),
    );
    return bodies;
}

describe("bookHour", () => {
    it("sends the hour and the archer, and nothing else", async () => {
        const bodies = answer(() => HttpResponse.json({ outcome: "booked" }));

        await bookHour(pick, { ...robin, target: "2b" } as typeof robin);

        expect(bodies).toEqual([{ ...pick, ...robin }]);
    });

    // The table in plan section 3.3.
    it.each([
        { status: 200, body: { outcome: "booked" }, result: "booked" },
        { status: 200, body: { outcome: "taken" }, result: "taken" },
        { status: 200, body: { outcome: "notBooked" }, result: "notBooked" },
        { status: 200, body: { outcome: "notKnown" }, result: "notKnown" },
        { status: 200, body: { outcome: "other" }, result: "notKnown" },
        { status: 200, body: null, result: "notKnown" },
        { status: 400, body: { reason: "started" }, result: "started" },
        { status: 400, body: { title: "No." }, result: "notBooked" },
        { status: 429, body: { title: "Wait." }, result: "tooMany" },
        { status: 500, body: { title: "Error." }, result: "notKnown" },
        { status: 504, body: {}, result: "notKnown" },
    ])("gives $result for $status with $body", async (row) => {
        const bodies = answer(() =>
            HttpResponse.json(row.body, { status: row.status }),
        );

        expect(await bookHour(pick, robin)).toBe(row.result);
        expect(bodies).toHaveLength(1);
    });

    it.each([
        { status: 200, result: "notKnown" },
        { status: 400, result: "notBooked" },
        { status: 429, result: "tooMany" },
        { status: 502, result: "notKnown" },
    ])("gives $result for $status with a web page", async (row) => {
        answer(() => HttpResponse.html("<h1>Error</h1>", row));

        expect(await bookHour(pick, robin)).toBe(row.result);
    });

    it("does not know the result when the connection is lost", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const bodies = answer(() => HttpResponse.error());

        expect(await bookHour(pick, robin)).toBe("notKnown");
        expect(bodies).toHaveLength(1);
    });

    it("does not know the result after 60 seconds", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const time = new AbortController();
        const timeout = vi
            .spyOn(AbortSignal, "timeout")
            .mockReturnValue(time.signal);
        answer(() => new Promise<never>(() => {}));

        const result = bookHour(pick, robin);
        time.abort(new DOMException("Too slow.", "TimeoutError"));

        expect(await result).toBe("notKnown");
        expect(timeout).toHaveBeenCalledWith(60_000);
    });
});
