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
import { exampleWeek } from "@/test/exampleWeek";
import { fetchWeek, NoDayLoadedError, WeekReadError } from "./weekApi";

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
});
afterAll(() => server.close());

const noDayLoaded = exampleWeek.map(({ date }) => ({
    date,
    loaded: false,
    free: null,
}));

function read() {
    return fetchWeek(new AbortController().signal);
}

describe("fetchWeek", () => {
    it("gives the week, also when only one day loaded", async () => {
        const days = [exampleWeek[0], ...noDayLoaded.slice(1)];
        server.use(http.get("/api/week", () => HttpResponse.json({ days })));

        expect(await read()).toEqual({ days });
    });

    it("names the days to read from Picktime itself", async () => {
        const queries: string[] = [];
        server.use(
            http.get("/api/week", ({ request }) => {
                queries.push(new URL(request.url).search);
                return HttpResponse.json({ days: exampleWeek });
            }),
        );

        await read();
        await fetchWeek(new AbortController().signal, [
            "2026-12-22",
            "2026-12-24",
        ]);

        expect(queries).toEqual(["", "?fresh=2026-12-22,2026-12-24"]);
    });

    it("fails when no day loaded", async () => {
        server.use(
            http.get("/api/week", () =>
                HttpResponse.json({ days: noDayLoaded }),
            ),
        );

        await expect(read()).rejects.toThrow(NoDayLoadedError);
    });

    it("fails when the API gives an error", async () => {
        server.use(
            http.get("/api/week", () => HttpResponse.json({}, { status: 500 })),
        );

        await expect(read()).rejects.toThrow(WeekReadError);
    });

    it("stops after 45 seconds", async () => {
        const time = new AbortController();
        const timeout = vi
            .spyOn(AbortSignal, "timeout")
            .mockReturnValue(time.signal);
        server.use(http.get("/api/week", () => new Promise<never>(() => {})));

        const week = read();
        time.abort(new DOMException("Too slow.", "TimeoutError"));

        await expect(week).rejects.toThrow("Too slow.");
        expect(timeout).toHaveBeenCalledWith(45_000);
    });
});
