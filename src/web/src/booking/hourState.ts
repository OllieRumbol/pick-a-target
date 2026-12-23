// What one hour of one day shows in week view (design section 5).

import {
    halfTargetNames,
    type Day,
    type HalfTargetName,
} from "@/services/weekApi";
import { hasStarted, type LondonHour } from "./hours";

export type HourState =
    | { kind: "past" }
    | { kind: "loading" }
    | { kind: "notLoaded" }
    | { kind: "full" }
    | { kind: "free"; free: HalfTargetName[] };

// `day` is undefined until the week has loaded.
export function hourState(
    day: Day | undefined,
    date: string,
    hour: number,
    now: LondonHour,
): HourState {
    // First, because Picktime leaves out a started hour, so it would look booked.
    if (hasStarted(date, hour, now)) {
        return { kind: "past" };
    }
    if (day === undefined) {
        return { kind: "loading" };
    }
    if (!day.loaded) {
        return { kind: "notLoaded" };
    }

    const free = halfTargetNames.filter((name) =>
        day.free[name].includes(hour),
    );
    return free.length === 0 ? { kind: "full" } : { kind: "free", free };
}
