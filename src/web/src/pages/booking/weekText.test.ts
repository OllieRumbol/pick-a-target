import { afterEach, describe, expect, it, vi } from "vitest";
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
        },
    );
});

describe("hoursText", () => {
    it("lists the start hours as times", () => {
        expect(hoursText([7, 8, 17])).toBe("07:00, 08:00, 17:00");
    });

    it("says when no hour is free", () => {
        expect(hoursText([])).toBe("no free hours");
    });
});
