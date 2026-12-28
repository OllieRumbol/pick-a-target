import { describe, expect, it } from "vitest";
import type { AddedDay } from "@/booking/addHours";
import type { HalfTargetName } from "@/services/weekApi";
import { addedText } from "./addedText";

function day(
    date: string,
    added: Record<number, HalfTargetName>,
    others: Partial<AddedDay> = {},
): AddedDay {
    return {
        date,
        loaded: true,
        added: Object.entries(added).map(([hour, target]) => ({
            date,
            hour: Number(hour),
            target,
        })),
        full: [],
        past: [],
        ...others,
    };
}

const saturday = "2026-12-26";
const sunday = "2026-12-27";

describe("addedText", () => {
    it("is the design's example", () => {
        const days = [day(saturday, { 19: "1a" }), day(sunday, { 19: "2b" })];

        expect(addedText(days, "2b")).toBe(
            "Added 2 hours. Sat 26: on 1a, as 2b is booked.",
        );
    });

    it("names only the total when all is on Your target", () => {
        expect(addedText([day(saturday, { 19: "2b" })], "2b")).toBe(
            "Added 1 hour.",
        );
    });

    it("says that nothing was added", () => {
        expect(addedText([day(saturday, {})], "2b")).toBe("Nothing added.");
    });

    it("names each half-target once when one day has several", () => {
        const days = [day(saturday, { 17: "2b", 18: "3a", 19: "3a" })];

        expect(addedText(days, "2b")).toBe(
            "Added 3 hours. Sat 26: on 2b and 3a.",
        );
        expect(addedText(days, "1a")).toBe(
            "Added 3 hours. Sat 26: on 2b and 3a, as 1a is booked.",
        );
    });

    it("with Any, names the half-targets only when there are several", () => {
        expect(addedText([day(saturday, { 17: "3a", 18: "3a" })], "Any")).toBe(
            "Added 2 hours.",
        );
        expect(addedText([day(saturday, { 17: "3a", 18: "4b" })], "Any")).toBe(
            "Added 2 hours. Sat 26: on 3a and 4b.",
        );
    });

    it("names the hours that are full or have passed", () => {
        const one = [day(saturday, {}, { past: [17], full: [18] })];
        const several = [
            day(saturday, {}, { past: [15, 16, 17], full: [18, 19] }),
        ];

        expect(addedText(one, "2b")).toBe(
            "Nothing added. Sat 26: 18:00 is full, 17:00 has passed.",
        );
        expect(addedText(several, "2b")).toBe(
            "Nothing added. Sat 26: 18:00 and 19:00 are full, 15:00, 16:00 and 17:00 have passed.",
        );
    });

    it("says that a day did not load", () => {
        const days = [
            day(saturday, {}, { loaded: false }),
            day(sunday, { 19: "2b" }),
        ];

        expect(addedText(days, "2b")).toBe("Added 1 hour. Sat 26 didn’t load.");
    });
});
