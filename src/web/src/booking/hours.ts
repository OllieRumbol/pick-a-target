// The words that the picking rules share: an hour that is picked, and an hour that is free.

import type { Day, HalfTargetName } from "@/services/weekApi";

export type LoadedDay = Extract<Day, { loaded: true }>;

// The start of each hour that can be booked: 07:00 to 22:00.
export const allHours = Array.from({ length: 16 }, (_, index) => index + 7);

// One hour that the archer picked. The date is a London date, such as "2026-12-22".
export type PickedHour = {
    date: string;
    hour: number;
    target: HalfTargetName;
};

// The date and the hour in London now. At 17:45 the hour is 17.
export type LondonHour = { date: string; hour: number };

// "Your target" in the archer's details.
export type YourTarget = HalfTargetName | "Any";

// An hour starts on the hour, so the hour that London is in now has started.
export function hasStarted(
    date: string,
    hour: number,
    now: LondonHour,
): boolean {
    // Dates in this form sort in time order as text.
    return date < now.date || (date === now.date && hour <= now.hour);
}

export function picksAt(
    picks: PickedHour[],
    date: string,
    hour: number,
): PickedHour[] {
    return picks.filter((pick) => pick.date === date && pick.hour === hour);
}

// Free to pick: Picktime lists the hour, it has not started, and it is not picked yet.
export function isFree(
    day: LoadedDay,
    target: HalfTargetName,
    hour: number,
    now: LondonHour,
    picks: PickedHour[],
): boolean {
    const isPicked = picksAt(picks, day.date, hour).some(
        (pick) => pick.target === target,
    );

    return (
        day.free[target].includes(hour) &&
        !hasStarted(day.date, hour, now) &&
        !isPicked
    );
}
