import { afterEach, describe, expect, it, vi } from "vitest";
import { londonClock, londonHour, weekFrom } from "./londonTime";

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("londonHour and londonClock", () => {
    // In summer, London is an hour ahead of UTC.
    it.each([
        {
            time: "2026-12-22T17:05:00Z",
            date: "2026-12-22",
            hour: 17,
            clock: "17:05",
        },
        {
            time: "2026-07-01T17:05:00Z",
            date: "2026-07-01",
            hour: 18,
            clock: "18:05",
        },
        {
            time: "2026-12-22T00:00:00Z",
            date: "2026-12-22",
            hour: 0,
            clock: "00:00",
        },
        {
            time: "2026-07-01T23:30:00Z",
            date: "2026-07-02",
            hour: 0,
            clock: "00:30",
        },
        // The clocks go forward at 01:00 on 28 March 2027.
        {
            time: "2027-03-28T00:59:00Z",
            date: "2027-03-28",
            hour: 0,
            clock: "00:59",
        },
        {
            time: "2027-03-28T01:00:00Z",
            date: "2027-03-28",
            hour: 2,
            clock: "02:00",
        },
    ])("give $date, $clock for $time", ({ time, date, hour, clock }) => {
        expect(londonHour(new Date(time))).toEqual({ date, hour });
        expect(londonClock(new Date(time))).toBe(clock);
    });

    it.each(["America/Los_Angeles", "Pacific/Kiritimati"])(
        "stay the same on a device in %s",
        async (timeZone) => {
            vi.stubEnv("TZ", timeZone);
            // Loaded again, because it reads the time zone once, when it loads.
            vi.resetModules();
            const away = await import("./londonTime");

            const time = new Date("2026-12-22T17:05:00Z");

            expect(away.londonHour(time)).toEqual({
                date: "2026-12-22",
                hour: 17,
            });
            expect(away.londonClock(time)).toBe("17:05");
        },
    );
});

describe("weekFrom", () => {
    it("gives the date and the next 7, into a new year", () => {
        expect(weekFrom("2026-12-27")).toEqual([
            "2026-12-27",
            "2026-12-28",
            "2026-12-29",
            "2026-12-30",
            "2026-12-31",
            "2027-01-01",
            "2027-01-02",
            "2027-01-03",
        ]);
    });

    it("gives each day once in the week when the clocks change", () => {
        const dates = weekFrom("2027-03-25");

        expect(new Set(dates).size).toBe(8);
        expect(dates[7]).toBe("2027-04-01");
    });
});
