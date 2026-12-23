import { describe, expect, it } from "vitest";
import { halfTargetNames, type Day } from "@/services/weekApi";
import { dayWith, exampleNow, exampleWeek } from "@/test/exampleWeek";
import { addHours } from "./addHours";
import type { PickedHour, YourTarget } from "./hours";

const tuesday = "2026-12-22";
const wednesday = "2026-12-23";
const thursday = "2026-12-24";
const saturday = "2026-12-26";
const sunday = "2026-12-27";

type Options = {
    days?: Day[];
    picks?: PickedHour[];
    yourTarget?: YourTarget;
};

function add(
    dates: string[],
    from: number,
    to: number,
    { days = exampleWeek, picks = [], yourTarget = "2b" }: Options = {},
) {
    return addHours({
        days,
        dates,
        from,
        to,
        now: exampleNow,
        picks,
        yourTarget,
    });
}

function allPicks(result: ReturnType<typeof addHours>): PickedHour[] {
    return result.flatMap((day) => day.added);
}

describe("addHours, the worked examples in spec section 6.6", () => {
    it("adds Tuesday and Thursday, 17:00 to 20:00, and says what is full", () => {
        expect(add([tuesday, thursday], 17, 20)).toEqual([
            {
                date: tuesday,
                loaded: true,
                added: [
                    { date: tuesday, hour: 17, target: "2a" },
                    { date: tuesday, hour: 18, target: "2a" },
                    { date: tuesday, hour: 19, target: "2a" },
                ],
                full: [],
                past: [],
            },
            {
                date: thursday,
                loaded: true,
                added: [{ date: thursday, hour: 17, target: "1b" }],
                full: [18, 19],
                past: [],
            },
        ]);
    });

    it("adds Saturday on 1a and Sunday on 2b, 19:00 to 20:00", () => {
        expect(allPicks(add([saturday, sunday], 19, 20))).toEqual([
            { date: saturday, hour: 19, target: "1a" },
            { date: sunday, hour: 19, target: "2b" },
        ]);
    });

    it("adds nothing when the same days and times are added again", () => {
        const picks = allPicks(add([tuesday, thursday], 17, 20));

        const again = add([tuesday, thursday], 17, 20, { picks });

        expect(picks).toHaveLength(4);
        expect(allPicks(again)).toEqual([]);
        expect(again[1].full).toEqual([18, 19]);
    });

    it("with Any, adds both hours on one half-target, which can be any of the 8", () => {
        const chosen = Array.from({ length: 500 }, () => {
            const picks = allPicks(
                add([wednesday], 7, 9, { yourTarget: "Any" }),
            );

            expect(picks.map((pick) => pick.hour)).toEqual([7, 8]);
            expect(picks[0].target).toBe(picks[1].target);
            return picks[0].target;
        });

        expect([...new Set(chosen)].sort()).toEqual([...halfTargetNames]);
    });
});

describe("addHours, choosing one half-target for the whole time", () => {
    const targets = (booked: Parameters<typeof dayWith>[1]) =>
        allPicks(
            add([tuesday], 17, 20, { days: [dayWith(tuesday, booked)] }),
        ).map((pick) => pick.target);

    it("leaves Your target when another one is free for more of the time", () => {
        expect(targets({ "2b": [18] })).toEqual(["1a", "1a", "1a"]);
    });

    it("keeps Your target when no other one is free for more of the time", () => {
        const booked = {
            "1a": [17],
            "1b": [17],
            "2a": [17],
            "2b": [18],
            "3a": [18],
            "3b": [19],
            "4a": [19],
            "4b": [19],
        };

        // 18:00 needs another half-target. The six that are free then are equally free around it.
        expect(targets(booked)).toEqual(["2b", "1a", "2b"]);
    });

    it("counts only the hours that are still to be added", () => {
        const booked = {
            "1a": [18],
            "1b": [17],
            "2a": [19],
            "2b": [18],
            "3a": [19],
            "3b": [19],
            "4a": [19],
            "4b": [19],
        };
        const picks: PickedHour[] = [{ date: tuesday, hour: 17, target: "4a" }];
        const days = [dayWith(tuesday, booked)];

        // 1b is booked at 17:00, but that hour is picked already.
        expect(allPicks(add([tuesday], 17, 20, { days, picks }))).toEqual([
            { date: tuesday, hour: 18, target: "1b" },
            { date: tuesday, hour: 19, target: "1b" },
        ]);
    });

    it("with Any, keeps the hours that need another half-target together", () => {
        const others = halfTargetNames.filter((target) => target !== "2b");
        const booked = {
            ...Object.fromEntries(
                others.map((target) => [target, [17, 18, 19]]),
            ),
            "2b": [20, 21],
        };
        const days = [dayWith(tuesday, booked)];

        for (let attempt = 0; attempt < 100; attempt++) {
            const picks = allPicks(
                add([tuesday], 17, 22, { days, yourTarget: "Any" }),
            );

            expect(picks).toHaveLength(5);
            expect(picks[3].target).toBe(picks[4].target);
        }
    });

    it("with Any, never starts on one that is free for less of the time", () => {
        const days = [dayWith(tuesday, { "1a": [17], "3b": [18], "4b": [19] })];

        const chosen = Array.from({ length: 500 }, () =>
            allPicks(add([tuesday], 17, 20, { days, yourTarget: "Any" })).map(
                (pick) => pick.target,
            ),
        ).flat();

        expect([...new Set(chosen)].sort()).toEqual([
            "1b",
            "2a",
            "2b",
            "3a",
            "4a",
        ]);
    });
});

describe("addHours, hours that cannot be added", () => {
    it("names the hours that have passed today", () => {
        expect(add(["2026-12-20"], 18, 22)).toEqual([
            {
                date: "2026-12-20",
                loaded: true,
                added: [
                    { date: "2026-12-20", hour: 20, target: "2b" },
                    { date: "2026-12-20", hour: 21, target: "2b" },
                ],
                full: [],
                past: [18, 19],
            },
        ]);
    });

    it("leaves an hour that is picked on any half-target, and adds the rest", () => {
        const picks: PickedHour[] = [{ date: sunday, hour: 20, target: "4a" }];

        expect(allPicks(add([sunday], 19, 22, { picks }))).toEqual([
            { date: sunday, hour: 19, target: "2b" },
            { date: sunday, hour: 21, target: "2b" },
        ]);
    });

    it("says that a day did not load, and adds the other days", () => {
        const days = exampleWeek.map((day): Day =>
            day.date === saturday
                ? { date: saturday, loaded: false, free: null }
                : day,
        );

        const result = add([saturday, sunday], 19, 20, { days });

        expect(result[0]).toEqual({
            date: saturday,
            loaded: false,
            added: [],
            full: [],
            past: [],
        });
        expect(result[1].added).toHaveLength(1);
    });

    it("gives the days in time order, and leaves out a day that is not in the week", () => {
        const result = add([sunday, "2026-12-19", tuesday], 19, 20);

        expect(result.map((day) => day.date)).toEqual([tuesday, sunday]);
    });
});
