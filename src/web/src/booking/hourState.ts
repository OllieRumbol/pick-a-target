// What one hour shows in week view and in day view (design section 5).

import {
    halfTargetNames,
    type Day,
    type HalfTargetName,
} from "@/services/weekApi";
import {
    hasStarted,
    picksAt,
    type LoadedDay,
    type LondonHour,
    type PickedHour,
} from "./hours";

export type HourState =
    | { kind: "past" }
    | { kind: "loading" }
    | { kind: "notLoaded" }
    | { kind: "full" }
    | { kind: "mine"; targets: HalfTargetName[] }
    | { kind: "free"; free: HalfTargetName[] };

// `day` is undefined until the week has loaded.
export function hourState(
    day: Day | undefined,
    date: string,
    hour: number,
    now: LondonHour,
    picks: PickedHour[],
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

    const mine = picksAt(picks, date, hour).map((pick) => pick.target);
    if (mine.length > 0) {
        return { kind: "mine", targets: mine.sort() };
    }

    const free = halfTargetNames.filter((name) =>
        day.free[name].includes(hour),
    );
    return free.length === 0 ? { kind: "full" } : { kind: "free", free };
}

export type TargetState = "past" | "loading" | "free" | "booked" | "mine";

// One half-target in one hour. `day` is undefined until the week has loaded.
export function targetState(
    day: LoadedDay | undefined,
    date: string,
    hour: number,
    target: HalfTargetName,
    now: LondonHour,
    picks: PickedHour[],
): TargetState {
    // First, for the same reason as in the week.
    if (hasStarted(date, hour, now)) {
        return "past";
    }
    if (day === undefined) {
        return "loading";
    }
    if (picksAt(picks, date, hour).some((pick) => pick.target === target)) {
        return "mine";
    }
    return day.free[target].includes(hour) ? "free" : "booked";
}
