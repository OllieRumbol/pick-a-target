import { describe, expect, it } from "vitest";
import {
    halfTargetNames,
    type Day,
    type HalfTargetName,
} from "@/services/weekApi";
import { dayWith, exampleNow, exampleWeek } from "@/test/exampleWeek";
import { inTimeOrder, type PickedHour } from "./hours";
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
        ).toEqual([
            {
                date: tuesday,
                hour: 17,
                target: "4a",
                isPickedInDayView: true,
            },
        ]);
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

// The hours of Tuesday, one press after the other. The free hours are all but these bookings.
describe("a block of hours in week view", () => {
    type Press = [hour: number, target?: HalfTargetName];

    function press(
        booked: Parameters<typeof dayWith>[1],
        presses: Press[],
        picks: PickedHour[] = [],
    ) {
        const week = { days: [dayWith(tuesday, booked)] };
        const allPicks = presses.reduce(
            (picksSoFar, [hour, target = null]) =>
                addPicks(picksSoFar, [{ date: tuesday, hour, target }], {
                    ...situation,
                    week,
                }),
            picks,
        );

        return inTimeOrder(allPicks).map(
            ({ hour, target }) => `${hour} ${target}`,
        );
    }

    const full = (...hours: number[]) =>
        Object.fromEntries(halfTargetNames.map((target) => [target, hours]));

    it.each<{ why: string; presses: Press[] }>([
        { why: "down", presses: [[17], [18], [19]] },
        { why: "up", presses: [[19], [18], [17]] },
        { why: "with the middle last", presses: [[17], [19], [18]] },
    ])(
        "moves to one half-target when Your target is not free for all of it, picked $why",
        ({ presses }) => {
            expect(press({ "2b": [19] }, presses)).toEqual([
                "17 1a",
                "18 1a",
                "19 1a",
            ]);
        },
    );

    it("moves to the first in the order 1a to 4b that is free for all of it", () => {
        const booked = { "1a": [17], "1b": [18], "2a": [19], "2b": [19] };

        expect(press(booked, [[17], [18], [19]])).toEqual([
            "17 3a",
            "18 3a",
            "19 3a",
        ]);
    });

    it("moves to Your target when that is free for all of it", () => {
        // Your target was another one when these hours were picked.
        const picks: PickedHour[] = [
            { date: tuesday, hour: 17, target: "4a" },
            { date: tuesday, hour: 19, target: "3a" },
        ];

        expect(press({}, [[18]], picks)).toEqual(["17 2b", "18 2b", "19 2b"]);
    });

    it("stays where it is when no half-target is free for all of it", () => {
        // Only 1a is free at 19:00, and it is booked at 17:00.
        const booked = { ...full(19), "1a": [17] };

        expect(press(booked, [[17], [18], [19]])).toEqual([
            "17 2b",
            "18 2b",
            "19 1a",
        ]);
    });

    it("never moves a half-target that was picked in day view", () => {
        // 2b is free at 17:00 only, and 1a is free for all of it.
        expect(press({ "2b": [18] }, [[17, "2b"], [18]])).toEqual([
            "17 2b",
            "18 1a",
        ]);
    });

    it("joins the half-target that was picked in day view when it is free", () => {
        // 17:00 goes on 2b first, which is booked at 18:00. 4a is free for all of it.
        expect(
            press({ "2b": [18], "1a": [18] }, [[19, "4a"], [17], [18]]),
        ).toEqual(["17 4a", "18 4a", "19 4a"]);
    });

    it("does not put two picks on one half-target in one hour", () => {
        // 17:00 is on 2b, and on 1a from day view.
        expect(press({ "2b": [18] }, [[17], [17, "1a"], [18]])).toEqual([
            "17 1a",
            "17 2b",
            "18 1a",
        ]);
    });

    it("leaves alone the picks before and after a gap, and on another day", () => {
        const picks: PickedHour[] = [
            { date: tuesday, hour: 15, target: "2b" },
            { date: tuesday, hour: 20, target: "2b" },
            { date: thursday, hour: 17, target: "2b" },
        ];

        expect(press({ "2b": [18] }, [[17], [18]], picks)).toEqual([
            "15 2b",
            "17 1a",
            "18 1a",
            "20 2b",
            "17 2b",
        ]);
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
