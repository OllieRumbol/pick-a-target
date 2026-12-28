import { describe, expect, it } from "vitest";
import type { Day } from "@/services/weekApi";
import { exampleNow, exampleWeek } from "@/test/exampleWeek";
import type { PickedHour } from "./hours";
import { addPicks, isPicked, removePicks, removeRun } from "./picks";

const tuesday = "2026-12-22";
const thursday = "2026-12-24";
const situation = {
    week: { days: exampleWeek },
    now: exampleNow,
    yourTarget: "2b",
} as const;

const inWeekView = (date: string, ...hours: number[]) =>
    hours.map((hour) => ({ date, hour, target: null }));

describe("addPicks", () => {
    // 2b is booked from 16:00 to 20:00, and 1a, 1b and 3b at 18:00.
    it("keeps a drag down the evening on one half-target", () => {
        expect(
            addPicks([], inWeekView(tuesday, 17, 18, 19), situation),
        ).toEqual([
            { date: tuesday, hour: 17, target: "2a" },
            { date: tuesday, hour: 18, target: "2a" },
            { date: tuesday, hour: 19, target: "2a" },
        ]);
    });

    // 2b is Your target, and it is free again at 20:00.
    it("stays on the half-target of the hour before it in the same drag", () => {
        expect(addPicks([], inWeekView(tuesday, 19, 20), situation)).toEqual([
            { date: tuesday, hour: 19, target: "2a" },
            { date: tuesday, hour: 20, target: "2a" },
        ]);
    });

    it("picks the exact half-target in day view", () => {
        expect(
            addPicks(
                [],
                [{ date: tuesday, hour: 17, target: "4a" }],
                situation,
            ),
        ).toEqual([{ date: tuesday, hour: 17, target: "4a" }]);
    });

    it.each([
        { why: "is booked", date: tuesday, hour: 17, target: "2b" },
        { why: "is full", date: thursday, hour: 18, target: null },
        { why: "has started", date: "2026-12-20", hour: 19, target: null },
        {
            why: "is not in the week",
            date: "2026-12-30",
            hour: 9,
            target: null,
        },
    ] as const)("leaves out an hour that $why", ({ date, hour, target }) => {
        const picks: PickedHour[] = [{ date: tuesday, hour: 9, target: "1a" }];

        expect(addPicks(picks, [{ date, hour, target }], situation)).toEqual(
            picks,
        );
    });

    it("leaves out a day that did not load", () => {
        const days: Day[] = [{ date: tuesday, loaded: false, free: null }];

        expect(
            addPicks([], inWeekView(tuesday, 9), {
                ...situation,
                week: { days },
            }),
        ).toEqual([]);
    });

    it("does not pick a second half-target for an hour in week view", () => {
        const picks: PickedHour[] = [{ date: tuesday, hour: 9, target: "1a" }];

        expect(addPicks(picks, inWeekView(tuesday, 9), situation)).toEqual(
            picks,
        );
    });
});

describe("picks in one hour", () => {
    const picks: PickedHour[] = [
        { date: tuesday, hour: 9, target: "1a" },
        { date: tuesday, hour: 9, target: "3a" },
        { date: tuesday, hour: 10, target: "1a" },
        { date: thursday, hour: 9, target: "1a" },
    ];

    it("are found and removed one by one in day view", () => {
        const hour = { date: tuesday, hour: 9, target: "3a" } as const;

        expect(isPicked(picks, hour)).toBe(true);
        expect(isPicked(picks, { ...hour, target: "4a" })).toBe(false);
        expect(removePicks(picks, [hour])).toEqual([
            picks[0],
            picks[2],
            picks[3],
        ]);
    });

    it("are found and removed together in week view", () => {
        const [hour] = inWeekView(tuesday, 9);

        expect(isPicked(picks, hour)).toBe(true);
        expect(isPicked(picks, { ...hour, hour: 11 })).toBe(false);
        expect(removePicks(picks, [hour])).toEqual([picks[2], picks[3]]);
    });
});

describe("removeRun", () => {
    it("removes only the hours of that run", () => {
        const kept: PickedHour[] = [
            { date: tuesday, hour: 8, target: "2a" },
            { date: tuesday, hour: 12, target: "2a" },
            { date: tuesday, hour: 10, target: "2b" },
            { date: thursday, hour: 10, target: "2a" },
        ];
        const run: PickedHour[] = [
            { date: tuesday, hour: 10, target: "2a" },
            { date: tuesday, hour: 11, target: "2a" },
        ];

        expect(
            removeRun([...kept, ...run], {
                date: tuesday,
                target: "2a",
                from: 10,
                to: 12,
            }),
        ).toEqual(kept);
    });
});
