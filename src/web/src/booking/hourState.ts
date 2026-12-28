// What one hour shows in week view and in day view (design section 5).

import {
    halfTargetNames,
    type Day,
    type HalfTargetName,
} from "@/services/weekApi";
import { hasStarted, type LoadedDay, type LondonHour } from "./hours";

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

export type TargetState = "past" | "loading" | "free" | "booked";

// One half-target in one hour. `day` is undefined until the week has loaded.
export function targetState(
    day: LoadedDay | undefined,
    date: string,
    hour: number,
    target: HalfTargetName,
    now: LondonHour,
): TargetState {
    // First, for the same reason as in the week.
    if (hasStarted(date, hour, now)) {
        return "past";
    }
    if (day === undefined) {
        return "loading";
    }
    return day.free[target].includes(hour) ? "free" : "booked";
}
