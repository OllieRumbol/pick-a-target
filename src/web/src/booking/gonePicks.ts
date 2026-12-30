// The picks that can no longer be booked, after a new read of the week (spec section 6.1
// rule 7).

import type { Week } from "@/services/weekApi";
import { hasStarted, type LondonHour, type PickedHour } from "./hours";

export type CheckedPicks = {
    kept: PickedHour[];
    booked: PickedHour[];
    started: PickedHour[];
};

export function checkPicks(
    picks: PickedHour[],
    week: Week,
    now: LondonHour,
): CheckedPicks {
    const checked: CheckedPicks = { kept: [], booked: [], started: [] };

    for (const pick of picks) {
        const day = week.days.find((day) => day.date === pick.date);

        // First, because Picktime leaves out a started hour, so it would look booked. A day
        // that is over has left the week, and its hours have started too.
        if (hasStarted(pick.date, pick.hour, now)) {
            checked.started.push(pick);
        } else if (day?.loaded && !day.free[pick.target].includes(pick.hour)) {
            checked.booked.push(pick);
        } else {
            // Also when the day did not load, because the hour may still be free.
            checked.kept.push(pick);
        }
    }

    return checked;
}
