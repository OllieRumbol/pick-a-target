import { describe, expect, it } from "vitest";
import type { HalfTargetName } from "@/services/weekApi";
import { exampleNow, exampleWeek } from "@/test/exampleWeek";
import { addHours } from "./addHours";
import type { PickedHour } from "./hours";
import { findDayOverLimit, joinRuns } from "./runs";

const tuesday = "2026-12-22";
const thursday = "2026-12-24";

function picksOn(
    date: string,
    target: HalfTargetName,
    hours: number[],
): PickedHour[] {
    return hours.map((hour) => ({ date, hour, target }));
}

describe("joinRuns", () => {
    it("gives nothing when nothing is picked", () => {
        expect(joinRuns([])).toEqual([]);
    });

    it("joins hours next to each other on one half-target, in any order", () => {
        expect(joinRuns(picksOn(tuesday, "2a", [19, 17, 18]))).toEqual([
            { date: tuesday, target: "2a", from: 17, to: 20 },
        ]);
    });

    it("keeps apart a gap, another half-target and another day", () => {
        const picks = [
            ...picksOn(thursday, "2a", [18]),
            ...picksOn(tuesday, "2a", [17, 20]),
            ...picksOn(tuesday, "1b", [18]),
        ];

        expect(joinRuns(picks)).toEqual([
            { date: tuesday, target: "2a", from: 17, to: 18 },
            { date: tuesday, target: "1b", from: 18, to: 19 },
            { date: tuesday, target: "2a", from: 20, to: 21 },
            { date: thursday, target: "2a", from: 18, to: 19 },
        ]);
    });

    it("gives each half-target its own run when two are picked for the same hours", () => {
        const picks = [
            ...picksOn(tuesday, "2b", [17, 18]),
            ...picksOn(tuesday, "2a", [17, 18]),
        ];

        expect(joinRuns(picks)).toEqual([
            { date: tuesday, target: "2a", from: 17, to: 19 },
            { date: tuesday, target: "2b", from: 17, to: 19 },
        ]);
    });

    it("does not change the picks", () => {
        const picks = picksOn(tuesday, "2a", [18, 17]);

        joinRuns(picks);

        expect(picks).toEqual(picksOn(tuesday, "2a", [18, 17]));
    });
});

describe("findDayOverLimit", () => {
    it("finds a day with 4 hours in a row", () => {
        const [{ added }] = addHours({
            days: exampleWeek,
            dates: [tuesday],
            from: 17,
            to: 21,
            now: exampleNow,
            picks: [],
            yourTarget: "2b",
        });

        expect(added).toHaveLength(4);
        expect(findDayOverLimit(added)).toBe(tuesday);
    });

    it("finds 4 hours in a row on different half-targets", () => {
        const picks = [
            ...picksOn(tuesday, "2a", [19, 20]),
            ...picksOn(tuesday, "1b", [17, 18]),
        ];

        expect(findDayOverLimit(picks)).toBe(tuesday);
    });

    it("finds the same 3 hours on two half-targets", () => {
        const picks = [
            ...picksOn(tuesday, "3a", [11, 12, 13]),
            ...picksOn(tuesday, "3b", [11, 12, 13]),
        ];

        expect(findDayOverLimit(picks)).toBe(tuesday);
    });

    it("finds 3 hours in a row, with one of them on two half-targets", () => {
        const picks = [
            ...picksOn(tuesday, "2a", [17, 18, 19]),
            ...picksOn(tuesday, "2b", [19]),
        ];

        expect(findDayOverLimit(picks)).toBe(tuesday);
    });

    it("finds one hour on four half-targets", () => {
        const picks = (["1a", "1b", "2a", "2b"] as const).flatMap((target) =>
            picksOn(tuesday, target, [22]),
        );

        expect(findDayOverLimit(picks)).toBe(tuesday);
    });

    it("gives the first day when two days are over", () => {
        const picks = [
            ...picksOn(thursday, "2a", [17, 18, 19, 20]),
            ...picksOn(tuesday, "2a", [7, 8, 9, 10]),
        ];

        expect(findDayOverLimit(picks)).toBe(tuesday);
    });

    it.each([
        { case: "nothing", picks: [] },
        {
            case: "two blocks of 3 hours",
            picks: picksOn(tuesday, "2a", [10, 11, 12, 17, 18, 19]),
        },
        {
            case: "3 hours in all, with one of them on two half-targets",
            picks: [
                ...picksOn(tuesday, "2a", [17, 18]),
                ...picksOn(tuesday, "2b", [18]),
            ],
        },
        {
            case: "4 hours with a gap, on two half-targets",
            picks: [
                ...picksOn(tuesday, "2a", [10, 12]),
                ...picksOn(tuesday, "2b", [10, 12]),
            ],
        },
        {
            case: "the last 2 hours of one day and the first 2 of another",
            picks: [
                ...picksOn(tuesday, "2a", [21, 22]),
                ...picksOn("2026-12-23", "2a", [7, 8]),
            ],
        },
    ])("gives null for $case", ({ picks }) => {
        expect(findDayOverLimit(picks)).toBeNull();
    });
});
