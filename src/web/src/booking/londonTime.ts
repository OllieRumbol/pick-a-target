// The date and the time in London, whatever the time zone of the device (spec section 6.1).

import type { LondonHour } from "./hours";

const londonFormat = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

export function londonHour(time: Date): LondonHour {
    const { year, month, day, hour } = londonParts(time);
    return { date: `${year}-${month}-${day}`, hour: Number(hour) };
}

// The time on the clock in London, such as "17:05".
export function londonClock(time: Date): string {
    const { hour, minute } = londonParts(time);
    return `${hour}:${minute}`;
}

// The London dates that the page shows: this date and the next 7.
export function weekFrom(date: string): string[] {
    const [year, month, day] = date.split("-").map(Number);

    return Array.from({ length: 8 }, (_, index) =>
        new Date(Date.UTC(year, month - 1, day + index))
            .toISOString()
            .slice(0, 10),
    );
}

function londonParts(time: Date): Record<string, string> {
    return Object.fromEntries(
        londonFormat.formatToParts(time).map((part) => [part.type, part.value]),
    );
}
