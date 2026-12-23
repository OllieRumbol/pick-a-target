// The example week in spec section 6.6: Sunday 20 to Sunday 27 December 2026, seen at
// 19:00 on the Sunday. The bookings are the invented ones in the design's mock-up.

import type { LondonHour } from "@/booking/hours";
import {
    halfTargetNames,
    type Day,
    type HalfTargetName,
} from "@/services/weekApi";

export const exampleNow: LondonHour = { date: "2026-12-20", hour: 19 };

type Bookings = Partial<Record<HalfTargetName, number[]>>;

const bookings: Record<string, Bookings> = {
    "2026-12-20": {
        "1a": [12, 18, 19],
        "1b": [12, 13, 14, 18, 19],
        "2a": [17, 18, 19],
        "2b": [18, 19],
        "3b": [11, 12, 13, 18, 19],
        "4b": [10, 11, 12, 16],
    },
    "2026-12-21": {
        "1a": [10, 11, 12, 13, 18, 19, 20],
        "1b": [10, 11, 17],
        "2a": [17, 18],
        "3a": [17],
        "3b": [10, 18],
        "4a": [19, 20],
        "4b": [18, 19, 20],
    },
    "2026-12-22": {
        "1a": [18],
        "1b": [17, 18],
        "2b": [12, 16, 17, 18, 19],
        "3b": [16, 17, 18],
    },
    "2026-12-23": {
        "1a": [16],
        "1b": [9, 10, 18, 19],
        "2a": [19],
        "2b": [12, 16, 17, 18],
        "3b": [12],
        "4a": [17],
        "4b": [11],
    },
    "2026-12-24": {
        "1a": [17, 18, 19, 20, 21],
        "1b": [12, 18, 19, 20, 21],
        "2a": [18, 19, 20, 21],
        "2b": [17, 18, 19, 20, 21],
        "3a": [16, 17, 18, 19, 20, 21],
        "3b": [16, 17, 18, 19, 20, 21],
        "4a": [17, 18, 19, 20, 21],
        "4b": [18, 19, 20, 21],
    },
    "2026-12-25": {
        "1a": [10, 11, 12],
        "2a": [18],
        "2b": [17, 18, 19, 20, 21],
        "3a": [17],
        "3b": [18, 19],
        "4a": [19],
        "4b": [11, 17],
    },
    "2026-12-26": {
        "1a": [16, 17, 18],
        "2a": [19],
        "2b": [18, 19, 20],
        "3a": [9, 16],
        "4a": [9, 16, 17],
        "4b": [18, 19, 20],
    },
    "2026-12-27": {
        "1a": [10, 19, 20, 21],
        "1b": [12, 13, 16, 17],
        "2a": [9, 18, 19],
        "2b": [17],
        "3a": [9, 10, 16, 17, 18],
        "4a": [12, 13, 14],
        "4b": [17, 18],
    },
};

const allHours = Array.from({ length: 16 }, (_, index) => index + 7);

// A loaded day with every hour free, less these bookings.
export function dayWith(date: string, booked: Bookings) {
    const freeHours = (target: HalfTargetName) =>
        allHours.filter((hour) => !booked[target]?.includes(hour));

    return {
        date,
        loaded: true as const,
        free: Object.fromEntries(
            halfTargetNames.map((target) => [target, freeHours(target)]),
        ) as Record<HalfTargetName, number[]>,
    };
}

export const exampleWeek: Day[] = Object.entries(bookings).map(
    ([date, booked]) => {
        const day = dayWith(date, booked);

        // Picktime leaves out the hours that have started.
        if (date === exampleNow.date) {
            for (const target of halfTargetNames) {
                day.free[target] = day.free[target].filter(
                    (hour) => hour > exampleNow.hour,
                );
            }
        }

        return day;
    },
);
