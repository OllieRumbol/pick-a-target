// "Add hours by day and time" (spec section 6.3, and the design, section 6).

import {
    halfTargetNames,
    type Day,
    type HalfTargetName,
} from "@/services/weekApi";
import { chooseHalfTarget, mostFreeTarget } from "./chooseHalfTarget";
import {
    hasStarted,
    isFree,
    picksAt,
    type LoadedDay,
    type LondonHour,
    type PickedHour,
} from "./hours";

type HoursToAdd = {
    days: Day[];
    dates: string[];
    from: number;
    to: number;
    now: LondonHour;
    picks: PickedHour[];
    yourTarget: HalfTargetName;
};

// What happened on one day. An hour that was picked already is in none of the lists.
export type AddedDay = {
    date: string;
    loaded: boolean;
    added: PickedHour[];
    full: number[];
    past: number[];
};

// Gives one result for each date, in time order. `to` is the end, so 17 to 20 is 3 hours.
export function addHours(request: HoursToAdd): AddedDay[] {
    return request.days
        .filter((day) => request.dates.includes(day.date))
        .map((day) =>
            day.loaded
                ? addHoursOnDay(day, request)
                : {
                      date: day.date,
                      loaded: false,
                      added: [],
                      full: [],
                      past: [],
                  },
        );
}

function addHoursOnDay(day: LoadedDay, request: HoursToAdd): AddedDay {
    const { from, to, now, picks, yourTarget } = request;
    const hours = Array.from({ length: to - from }, (_, index) => from + index);
    const past = hours.filter((hour) => hasStarted(day.date, hour, now));
    const wanted = hours.filter(
        (hour) =>
            !past.includes(hour) && picksAt(picks, day.date, hour).length === 0,
    );

    // One half-target for the whole time, where it is free.
    const mainTarget = mostFreeTarget(
        { day, now, picks, yourTarget },
        halfTargetNames,
        wanted,
    );
    const added: PickedHour[] = [];
    const full: number[] = [];

    for (const hour of wanted) {
        const picksSoFar = [...picks, ...added];
        const target = isFree(day, mainTarget, hour, now, picksSoFar)
            ? mainTarget
            : chooseHalfTarget(
                  { day, now, picks: picksSoFar, yourTarget },
                  hour,
              );

        if (target === null) {
            full.push(hour);
        } else {
            added.push({ date: day.date, hour, target });
        }
    }

    return { date: day.date, loaded: true, added, full, past };
}
