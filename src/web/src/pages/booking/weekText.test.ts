import { describe, expect, it } from "vitest";
import { dayLabel, hoursText } from "./weekText";

describe("dayLabel", () => {
    it.each([
        { date: "2026-12-22", label: "Tue 22" },
        { date: "2026-12-29", label: "Tue 29" },
        { date: "2027-01-03", label: "Sun 3" },
        { date: "2027-03-28", label: "Sun 28" },
    ])("gives $label for $date", ({ date, label }) => {
        expect(dayLabel(date)).toBe(label);
    });
});

describe("hoursText", () => {
    it("lists the start hours as times", () => {
        expect(hoursText([7, 8, 17])).toBe("07:00, 08:00, 17:00");
    });

    it("says when no hour is free", () => {
        expect(hoursText([])).toBe("no free hours");
    });
});
