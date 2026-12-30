import { describe, expect, it } from "vitest";
import type { PickedHour } from "@/booking/hours";
import {
    bookingNotes,
    bookingTitle,
    goneText,
    missingText,
    statusLabel,
} from "./bookingText";
import type { Booking, HourStatus } from "./useBooking";

const pick: PickedHour = { date: "2026-12-22", hour: 18, target: "2a" };
const laterPick: PickedHour = { date: "2026-12-22", hour: 19, target: "2a" };
const otherPick: PickedHour = { date: "2026-12-24", hour: 17, target: "1b" };

const takenLine =
    "Taken: someone else booked it first. Pick another hour if you need one.";
const refusedLine =
    "Not booked: Picktime refused it. Try again later, or book it on Picktime.";
const tooManyLine =
    "Not booked: that is a lot of hours in a short time. Wait 10 minutes, then try again.";
const startedLine = "Not booked: that hour has already started.";
const notKnownLine =
    "Check email: we got no answer, so it may be booked. Look for Picktime’s email before you try again.";

function bookingWith(...statuses: HourStatus[]): Booking {
    return {
        archer: {
            firstName: "Robin",
            lastName: "Sample",
            email: "robin@example.com",
        },
        hours: statuses.map((status) => ({ pick, status })),
    };
}

// The words in design section 7.
describe("the pop-up", () => {
    it("says how many hours it books, until the last answer", () => {
        const one = bookingWith("sending");
        const six = bookingWith(
            "booked",
            "taken",
            "sending",
            "waiting",
            "waiting",
            "waiting",
        );

        expect(bookingTitle(one)).toBe("Booking 1 hour");
        expect(bookingTitle(six)).toBe("Booking 6 hours");
        expect(bookingNotes(six)).toEqual([
            "Keep this page open. Each hour takes a few seconds.",
        ]);
    });

    it("says who it booked for when every hour is booked", () => {
        const booking = bookingWith("booked", "booked");

        expect(bookingTitle(booking)).toBe("You’re booked");
        expect(bookingNotes(booking)).toEqual([
            "Booked for Robin Sample. Picktime sends an email for each hour. To cancel, use that email.",
        ]);
    });

    it.each<{ statuses: HourStatus[]; title: string }>([
        { statuses: ["booked", "taken"], title: "1 of 2 hours booked" },
        { statuses: ["booked", "notKnown"], title: "1 of 2 hours booked" },
        { statuses: ["taken", "notBooked"], title: "Nothing was booked" },
        { statuses: ["tooMany", "started"], title: "Nothing was booked" },
        { statuses: ["taken", "notKnown"], title: "Check your email" },
        { statuses: ["notKnown"], title: "Check your email" },
    ])("has the title '$title' for $statuses", ({ statuses, title }) => {
        expect(bookingTitle(bookingWith(...statuses))).toBe(title);
    });

    it.each<{ status: HourStatus; label: string; line: string }>([
        { status: "taken", label: "Taken", line: takenLine },
        { status: "notBooked", label: "Not booked", line: refusedLine },
        { status: "tooMany", label: "Not booked", line: tooManyLine },
        { status: "started", label: "Not booked", line: startedLine },
        { status: "notKnown", label: "Check email", line: notKnownLine },
    ])("explains $status once", ({ status, label, line }) => {
        expect(statusLabel(status)).toBe(label);
        expect(bookingNotes(bookingWith("booked", status, status))).toEqual([
            line,
        ]);
    });

    it("explains each kind of result", () => {
        const booking = bookingWith("notKnown", "notBooked", "taken");

        expect(bookingNotes(booking)).toEqual([
            takenLine,
            refusedLine,
            notKnownLine,
        ]);
    });
});

describe("missingText", () => {
    it("names each missing detail", () => {
        expect(missingText(["email"])).toBe(
            "Add your email address at the top, then press Book again.",
        );
        expect(missingText(["firstName", "lastName", "email"])).toBe(
            "Add your first name, last name and email address at the top, then press Book again.",
        );
    });
});

describe("goneText", () => {
    it.each([
        {
            booked: [pick],
            started: [],
            text: "Tue 22, 2a, 18:00 has just been booked, so it is no longer in your picks.",
        },
        {
            booked: [pick, otherPick],
            started: [],
            text: "2 hours have just been booked, so they are no longer in your picks: Tue 22, 2a, 18:00 and Thu 24, 1b, 17:00.",
        },
        {
            booked: [],
            started: [pick],
            text: "Tue 22, 2a, 18:00 has started, so it is no longer in your picks.",
        },
        {
            booked: [],
            started: [pick, otherPick],
            text: "2 hours have started, so they are no longer in your picks: Tue 22, 2a, 18:00 and Thu 24, 1b, 17:00.",
        },
        {
            booked: [otherPick, pick, laterPick],
            started: [],
            text: "3 hours have just been booked, so they are no longer in your picks: Tue 22, 2a, 18:00 to 20:00 and Thu 24, 1b, 17:00.",
        },
        {
            booked: [],
            started: [pick, laterPick],
            text: "2 hours have started, so they are no longer in your picks: Tue 22, 2a, 18:00 to 20:00.",
        },
        {
            booked: [otherPick],
            started: [pick],
            text: "Thu 24, 1b, 17:00 has just been booked, so it is no longer in your picks. Tue 22, 2a, 18:00 has started, so it is no longer in your picks.",
        },
        { booked: [], started: [], text: "" },
    ])("says '$text'", ({ booked, started, text }) => {
        expect(goneText({ kept: [], booked, started })).toBe(text);
    });
});
