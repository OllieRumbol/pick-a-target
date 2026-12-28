// Picking and unpicking hours in the grid (spec section 6.3, and the design, section 6).

import type { HalfTargetName, Week } from "@/services/weekApi";
import { chooseHalfTarget } from "./chooseHalfTarget";
import {
    isFree,
    picksAt,
    type LondonHour,
    type PickedHour,
    type YourTarget,
} from "./hours";
import type { Run } from "./runs";

// One hour in the grid. In day view it is on one half-target. In week view the target is
// null, because the app chooses it.
export type GridHour = {
    date: string;
    hour: number;
    target: HalfTargetName | null;
};

type Situation = {
    week: Week;
    now: LondonHour;
    yourTarget: YourTarget;
};

export function isPicked(picks: PickedHour[], gridHour: GridHour): boolean {
    return picks.some((pick) => isIn(gridHour, pick));
}

// Picks each hour that is free, and leaves out the others.
export function addPicks(
    picks: PickedHour[],
    gridHours: GridHour[],
    { week, now, yourTarget }: Situation,
): PickedHour[] {
    let picksSoFar = picks;

    for (const { date, hour, target } of gridHours) {
        const day = week.days.find((day) => day.date === date);
        if (day === undefined || !day.loaded) {
            continue;
        }

        // One press in week view picks one half-target, so a picked hour stays as it is.
        if (target === null && picksAt(picksSoFar, date, hour).length > 0) {
            continue;
        }

        const chosen =
            target ??
            chooseHalfTarget({ day, now, picks: picksSoFar, yourTarget }, hour);
        if (chosen !== null && isFree(day, chosen, hour, now, picksSoFar)) {
            picksSoFar = [...picksSoFar, { date, hour, target: chosen }];
        }
    }

    return picksSoFar;
}

// In week view this removes the picks on every half-target in that hour.
export function removePicks(
    picks: PickedHour[],
    gridHours: GridHour[],
): PickedHour[] {
    return picks.filter(
        (pick) => !gridHours.some((gridHour) => isIn(gridHour, pick)),
    );
}

export function removeRun(picks: PickedHour[], run: Run): PickedHour[] {
    return picks.filter(
        (pick) =>
            pick.date !== run.date ||
            pick.target !== run.target ||
            pick.hour < run.from ||
            pick.hour >= run.to,
    );
}

function isIn(gridHour: GridHour, pick: PickedHour): boolean {
    return (
        pick.date === gridHour.date &&
        pick.hour === gridHour.hour &&
        (gridHour.target === null || pick.target === gridHour.target)
    );
}
