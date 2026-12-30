import { afterEach, describe, expect, it, vi } from "vitest";
import {
    dayLabel,
    dayMonthLabel,
    hourCount,
    joinWords,
    longDayLabel,
    weekLabel,
} from "./weekText";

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

describe("dayMonthLabel", () => {
    it.each([
        { date: "2026-12-22", label: "Tue 22 Dec" },
        { date: "2027-01-03", label: "Sun 3 Jan" },
        { date: "2027-03-28", label: "Sun 28 Mar" },
    ])("gives $label for $date", ({ date, label }) => {
        expect(dayMonthLabel(date)).toBe(label);
    });
});

describe("hourCount", () => {
    it("says one hour, and several hours", () => {
        expect(hourCount(1)).toBe("1 hour");
        expect(hourCount(6)).toBe("6 hours");
    });
});

describe("dayLabel on a device in another time zone", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    // The dates are London dates, so the label must not move with the device.
    it.each(["America/Los_Angeles", "Pacific/Kiritimati"])(
        "gives Tue 22 in %s",
        (timeZone) => {
            vi.stubEnv("TZ", timeZone);

            expect(dayLabel("2026-12-22")).toBe("Tue 22");
            expect(longDayLabel("2026-12-22")).toBe("Tuesday 22 December");
        },
    );
});

describe("longDayLabel", () => {
    it.each([
        { date: "2026-12-22", label: "Tuesday 22 December" },
        { date: "2027-01-03", label: "Sunday 3 January" },
    ])("gives $label for $date", ({ date, label }) => {
        expect(longDayLabel(date)).toBe(label);
    });
});

describe("weekLabel", () => {
    it("names the month once for a week in one month", () => {
        expect(weekLabel(["2026-12-20", "2026-12-21", "2026-12-27"])).toBe(
            "20 to 27 December",
        );
    });

    it("names both months for a week in two months", () => {
        expect(weekLabel(["2026-12-27", "2026-12-28", "2027-01-03"])).toBe(
            "27 December to 3 January",
        );
    });
});

describe("joinWords", () => {
    it.each([
        { words: ["Wed 23"], text: "Wed 23" },
        { words: ["Wed 23", "Thu 24"], text: "Wed 23 and Thu 24" },
        {
            words: ["Wed 23", "Thu 24", "Fri 25"],
            text: "Wed 23, Thu 24 and Fri 25",
        },
    ])("gives $text", ({ words, text }) => {
        expect(joinWords(words)).toBe(text);
    });
});
