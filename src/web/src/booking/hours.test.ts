import { describe, expect, it } from "vitest";
import { dayWith } from "@/test/exampleWeek";
import { hasStarted, isFree } from "./hours";

const now = { date: "2026-12-31", hour: 17 };

describe("hasStarted", () => {
    it.each([
        { date: "2026-12-30", hour: 22, started: true },
        { date: "2026-12-31", hour: 16, started: true },
        { date: "2026-12-31", hour: 17, started: true },
        { date: "2026-12-31", hour: 18, started: false },
        { date: "2027-01-01", hour: 7, started: false },
    ])(
        "gives $started for $date at $hour, when it is 17 on 31 December",
        ({ date, hour, started }) => {
            expect(hasStarted(date, hour, now)).toBe(started);
        },
    );
});

describe("isFree", () => {
    const day = dayWith("2026-12-31", { "2b": [19] });

    it("is free when Picktime lists the hour", () => {
        expect(isFree(day, "2a", 19, now, [])).toBe(true);
    });

    it("is not free when Picktime does not list the hour", () => {
        expect(isFree(day, "2b", 19, now, [])).toBe(false);
    });

    it("is not free when the hour has started since the week was read", () => {
        expect(isFree(day, "2a", 17, now, [])).toBe(false);
    });

    it("is not free when that half-target is picked for that hour", () => {
        const picks = [{ date: "2026-12-31", hour: 19, target: "2a" as const }];

        expect(isFree(day, "2a", 19, now, picks)).toBe(false);
        expect(isFree(day, "2a", 20, now, picks)).toBe(true);
        expect(isFree(day, "3a", 19, now, picks)).toBe(true);
    });
});
