// The words about a booking: the pop-up, and the messages in the Book bar (design section 7).

import type { CheckedPicks } from "@/booking/gonePicks";
import type { PickedHour } from "@/booking/hours";
import type { RequiredDetail } from "@/booking/missingDetails";
import { joinRuns, type Run } from "@/booking/runs";
import type { BookingResult } from "@/services/bookingApi";
import type { Booking, BookingHour, HourStatus } from "./useBooking";
import {
    dayLabel,
    dayMonthLabel,
    hourCount,
    hourLabel,
    joinWords,
} from "./weekText";

const statusLabels: Record<HourStatus, string> = {
    waiting: "Waiting",
    sending: "Booking…",
    booked: "Booked",
    taken: "Taken",
    notBooked: "Not booked",
    tooMany: "Not booked",
    started: "Not booked",
    notKnown: "Check email",
};

// In the order in which the pop-up shows them.
const resultLines: [BookingResult, string][] = [
    [
        "taken",
        "Taken: someone else booked it first. Pick another hour if you need one.",
    ],
    [
        "notBooked",
        "Not booked: Picktime refused it. Try again later, or book it on Picktime.",
    ],
    [
        "tooMany",
        "Not booked: that is a lot of hours in a short time. Wait 10 minutes, then try again.",
    ],
    ["started", "Not booked: that hour has already started."],
    [
        "notKnown",
        "Check email: we got no answer, so it may be booked. Look for Picktime’s email before you try again.",
    ],
];

const detailNames: Record<RequiredDetail, string> = {
    firstName: "first name",
    lastName: "last name",
    email: "email address",
};

// Such as "Tue 22 Dec, 2a, 17:00".
export function bookingHourLabel({ date, target, hour }: PickedHour): string {
    return `${dayMonthLabel(date)}, ${target}, ${hourLabel(hour)}`;
}

export function statusLabel(status: HourStatus): string {
    return statusLabels[status];
}

export function hasEnded({ hours }: Booking): boolean {
    return hours.every(
        ({ status }) => status !== "waiting" && status !== "sending",
    );
}

export function isAllBooked({ hours }: Booking): boolean {
    return hours.every(({ status }) => status === "booked");
}

export function bookingTitle(booking: Booking): string {
    const total = hourCount(booking.hours.length);

    if (!hasEnded(booking)) {
        return `Booking ${total}`;
    }
    if (isAllBooked(booking)) {
        return "You’re booked";
    }

    const booked = countWith(booking.hours, "booked");
    if (booked > 0) {
        return `${booked} of ${total} booked`;
    }
    return countWith(booking.hours, "notKnown") > 0
        ? "Check your email"
        : "Nothing was booked";
}

// One line for each kind of result.
export function bookingNotes(booking: Booking): string[] {
    if (!hasEnded(booking)) {
        return ["Keep this page open. Each hour takes a few seconds."];
    }
    if (isAllBooked(booking)) {
        const { firstName, lastName } = booking.archer;
        return [
            `Booked for ${firstName} ${lastName}. Picktime sends an email for each hour. To cancel, use that email.`,
        ];
    }
    return resultLines
        .filter(([result]) => countWith(booking.hours, result) > 0)
        .map(([, line]) => line);
}

function countWith(hours: BookingHour[], result: BookingResult): number {
    return hours.filter(({ status }) => status === result).length;
}

// Such as "Add your first name and email address at the top, then press Book again."
export function missingText(missing: RequiredDetail[]): string {
    const names = joinWords(missing.map((detail) => detailNames[detail]));
    return `Add your ${names} at the top, then press Book again.`;
}

// Says which picks have gone from the Book bar. Empty when none have.
export function goneText({ booked, started }: CheckedPicks): string {
    return [
        goneSentence(booked, "just been booked"),
        goneSentence(started, "started"),
    ]
        .filter((sentence) => sentence !== "")
        .join(" ");
}

function goneSentence(picks: PickedHour[], what: string): string {
    const names = joinWords(joinRuns(picks).map(goneRunLabel));

    switch (picks.length) {
        case 0:
            return "";
        case 1:
            return `${names} has ${what}, so it is no longer in your picks.`;
        default:
            return `${hourCount(picks.length)} have ${what}, so they are no longer in your picks: ${names}.`;
    }
}

// Such as "Tue 22, 2a, 17:00 to 20:00", or "Thu 24, 1b, 17:00" for one hour.
function goneRunLabel({ date, target, from, to }: Run): string {
    const start = `${dayLabel(date)}, ${target}, ${hourLabel(from)}`;
    return to - from === 1 ? start : `${start} to ${hourLabel(to)}`;
}
