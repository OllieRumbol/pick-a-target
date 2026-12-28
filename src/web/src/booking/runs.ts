// Picked hours in a row: the chips in the Book bar, and the club's 3-hour limit
// (the design, section 6).

import type { HalfTargetName } from "@/services/weekApi";
import { allHours, picksAt, type PickedHour } from "./hours";

// Hours next to each other on one half-target. `to` is the end, so 17 to 20 is 3 hours.
export type Run = {
    date: string;
    target: HalfTargetName;
    from: number;
    to: number;
};

// Joins the picks into runs, in time order.
export function joinRuns(picks: PickedHour[]): Run[] {
    const runs: Run[] = [];
    const inTimeOrder = [...picks].sort(
        (a, b) =>
            a.date.localeCompare(b.date) ||
            a.hour - b.hour ||
            a.target.localeCompare(b.target),
    );

    for (const { date, hour, target } of inTimeOrder) {
        const runBefore = runs.find(
            (run) =>
                run.date === date && run.target === target && run.to === hour,
        );

        if (runBefore) {
            runBefore.to = hour + 1;
        } else {
            runs.push({ date, target, from: hour, to: hour + 1 });
        }
    }

    return runs;
}

// The first day with more than 3 hours in one unbroken stretch, counting the hours on every
// half-target. Gives null when there is none. The page only warns: booking still works.
export function findDayOverLimit(picks: PickedHour[]): string | null {
    const dates = [...new Set(picks.map((pick) => pick.date))].sort();

    return dates.find((date) => isOverLimit(picks, date)) ?? null;
}

function isOverLimit(picks: PickedHour[], date: string): boolean {
    let hoursInStretch = 0;

    for (const hour of allHours) {
        const hoursPicked = picksAt(picks, date, hour).length;

        // An hour with no pick ends the stretch.
        hoursInStretch = hoursPicked === 0 ? 0 : hoursInStretch + hoursPicked;

        if (hoursInStretch > 3) {
            return true;
        }
    }

    return false;
}
