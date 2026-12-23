import { describe, expect, it } from "vitest";
import type { Day } from "@/services/weekApi";
import { dayWith } from "@/test/exampleWeek";
import { hourState } from "./hourState";
import type { LondonHour } from "./hours";

const date = "2026-12-22";
const morning: LondonHour = { date, hour: 8 };

const day = dayWith(date, {
    "1a": [18, 19],
    "1b": [19],
    "2a": [19],
    "2b": [17, 19],
    "3a": [19],
    "3b": [17, 19],
    "4a": [19],
    "4b": [19],
});
const notLoaded: Day = { date, loaded: false, free: null };

describe("hourState", () => {
    it("gives the free half-targets in order", () => {
        expect(hourState(day, date, 17, morning)).toEqual({
            kind: "free",
            free: ["1a", "1b", "2a", "3a", "4a", "4b"],
        });
    });

    it("gives full when all 8 half-targets are booked", () => {
        expect(hourState(day, date, 19, morning)).toEqual({ kind: "full" });
    });

    it("gives not loaded for a day that did not load", () => {
        expect(hourState(notLoaded, date, 17, morning)).toEqual({
            kind: "notLoaded",
        });
    });

    it("gives loading before the week has loaded", () => {
        expect(hourState(undefined, date, 17, morning)).toEqual({
            kind: "loading",
        });
    });

    // Picktime leaves out a started hour, so no half-target lists it.
    it.each([
        { name: "loaded", shown: day },
        { name: "not loaded", shown: notLoaded },
        { name: "still loading", shown: undefined },
    ])("gives past for a started hour when the day is $name", ({ shown }) => {
        expect(hourState(shown, date, 19, { date, hour: 19 })).toEqual({
            kind: "past",
        });
    });
});
