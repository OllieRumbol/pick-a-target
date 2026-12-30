import { describe, expect, it } from "vitest";
import { halfTargetNames, type HalfTargetName } from "@/services/weekApi";
import { dayWith } from "@/test/exampleWeek";
import { chooseHalfTarget } from "./chooseHalfTarget";
import type { PickedHour } from "./hours";

const date = "2026-12-22";
const now = { date: "2026-12-20", hour: 19 };

function pick(hour: number, target: HalfTargetName): PickedHour {
    return { date, hour, target };
}

function choose(
    booked: Parameters<typeof dayWith>[1],
    yourTarget: HalfTargetName,
    picks: PickedHour[] = [],
) {
    const day = dayWith(date, booked);
    return chooseHalfTarget({ day, now, picks, yourTarget }, 18);
}

describe("chooseHalfTarget", () => {
    it.each([
        { when: "before", hour: 17 },
        { when: "after", hour: 19 },
    ])(
        "keeps the half-target of the pick in the hour $when, ahead of Your target",
        ({ hour }) => {
            expect(choose({}, "2b", [pick(hour, "4a")])).toBe("4a");
        },
    );

    it("takes the pick in the hour before ahead of the one after", () => {
        const picks = [pick(19, "1b"), pick(17, "4a")];

        expect(choose({}, "2b", picks)).toBe("4a");
    });

    it("takes the pick in the hour after when the one before is booked now", () => {
        const picks = [pick(17, "4a"), pick(19, "1b")];

        expect(choose({ "4a": [18] }, "2b", picks)).toBe("1b");
    });

    it("takes the first in the order 1a to 4b when the hour before has two picks", () => {
        const picks = [pick(17, "4a"), pick(17, "1b")];

        expect(choose({}, "2b", picks)).toBe("1b");
    });

    it("does not follow a pick that is not next to the hour, or is on another day", () => {
        const picks = [
            pick(16, "4a"),
            pick(20, "4a"),
            { ...pick(17, "4a"), date: "2026-12-23" },
        ];

        expect(choose({}, "2b", picks)).toBe("2b");
    });

    it("chooses Your target when it is free", () => {
        // 2b is free for that hour only, and still comes first.
        expect(choose({ "2b": [16, 17, 19, 20] }, "2b")).toBe("2b");
    });

    it("chooses the half-target that is free for the most time around the hour", () => {
        const booked = {
            "1a": [17],
            "1b": [19],
            "2a": [16],
            "2b": [18],
            "3a": [20],
            "4a": [17, 19],
            "4b": [16, 20],
        };

        expect(choose(booked, "2b")).toBe("3b");
    });

    it("looks at 2 hours before and 2 hours after, and no further", () => {
        expect(choose({ "1a": [15, 21], "2b": [18] }, "2b")).toBe("1a");
    });

    it("does not count an hour around it that is picked as free", () => {
        const picks = [pick(16, "1a")];

        expect(choose({ "2b": [18] }, "2b", picks)).toBe("1b");
    });

    it("chooses the first in the order 1a to 4b when several are equally free", () => {
        expect(choose({ "2b": [18] }, "2b")).toBe("1a");
        expect(choose({ "1a": [18], "1b": [17], "2b": [18] }, "2b")).toBe("2a");
    });

    it("gives null when every half-target is booked", () => {
        const full = Object.fromEntries(
            halfTargetNames.map((target) => [target, [18]]),
        );

        expect(choose(full, "2b")).toBeNull();
    });

    it("gives null when the hour has started", () => {
        const day = dayWith(now.date, {});

        expect(
            chooseHalfTarget({ day, now, picks: [], yourTarget: "2b" }, 19),
        ).toBeNull();
    });
});
