import { describe, expect, it } from "vitest";
import { exampleNow, exampleWeek } from "@/test/exampleWeek";
import { checkPicks } from "./gonePicks";
import type { PickedHour } from "./hours";

const week = { days: exampleWeek };
const free: PickedHour = { date: "2026-12-22", hour: 18, target: "2a" };
const booked: PickedHour = { date: "2026-12-22", hour: 18, target: "2b" };

describe("checkPicks", () => {
    it("keeps the free picks, and finds the booked ones", () => {
        expect(checkPicks([booked, free], week, exampleNow)).toEqual({
            kept: [free],
            booked: [booked],
            started: [],
        });
    });

    it("finds an hour that has started, also when it left the free list", () => {
        const started: PickedHour = {
            date: "2026-12-20",
            hour: 19,
            target: "1a",
        };

        expect(checkPicks([started], week, exampleNow).started).toEqual([
            started,
        ]);
    });

    it("finds an hour on a day that is over", () => {
        const yesterday: PickedHour = {
            date: "2026-12-20",
            hour: 22,
            target: "2a",
        };
        const nextWeek = { days: exampleWeek.slice(1) };
        const nextDay = { date: "2026-12-21", hour: 0 };

        expect(checkPicks([yesterday], nextWeek, nextDay).started).toEqual([
            yesterday,
        ]);
    });

    it("keeps a pick on a day that did not load", () => {
        const notLoaded = {
            days: exampleWeek.map(({ date }) => ({
                date,
                loaded: false as const,
                free: null,
            })),
        };

        expect(checkPicks([booked], notLoaded, exampleNow).kept).toEqual([
            booked,
        ]);
    });
});
