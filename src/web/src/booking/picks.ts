// Picking and unpicking hours in the grid (spec section 6.3, and the design, section 6).

import {
    halfTargetNames,
    type HalfTargetName,
    type Week,
} from "@/services/weekApi";
import { chooseHalfTarget } from "./chooseHalfTarget";
import {
    isFree,
    picksAt,
    type LoadedDay,
    type LondonHour,
    type PickedHour,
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
    yourTarget: HalfTargetName;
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

        if (target !== null) {
            if (isFree(day, target, hour, now, picksSoFar)) {
                picksSoFar = [
                    ...picksSoFar,
                    { date, hour, target, isPickedInDayView: true },
                ];
            }
            continue;
        }

        // One press in week view picks one half-target, so a picked hour stays as it is.
        if (picksAt(picksSoFar, date, hour).length > 0) {
            continue;
        }

        const chosen = chooseHalfTarget(
            { day, now, picks: picksSoFar, yourTarget },
            hour,
        );
        if (chosen !== null) {
            picksSoFar = keepBlockTogether(
                [...picksSoFar, { date, hour, target: chosen }],
                hour,
                { day, now, yourTarget },
            );
        }
    }

    return picksSoFar;
}

// Puts the block of hours around this hour on one half-target: Your target when it is free for
// the whole block, else the first one that is. When none is, the picks stay as they are.
function keepBlockTogether(
    picks: PickedHour[],
    hour: number,
    {
        day,
        now,
        yourTarget,
    }: { day: LoadedDay; now: LondonHour; yourTarget: HalfTargetName },
): PickedHour[] {
    const block = picksInBlock(picks, day.date, hour);
    if (block.every((pick) => pick.target === block[0].target)) {
        return picks;
    }

    const movable = block.filter((pick) => !pick.isPickedInDayView);
    const fixed = block.filter((pick) => pick.isPickedInDayView);
    const otherPicks = picks.filter((pick) => !movable.includes(pick));
    const target = [yourTarget, ...halfTargetNames].find(
        (target) =>
            fixed.every((pick) => pick.target === target) &&
            movable.every((pick) =>
                isFree(day, target, pick.hour, now, otherPicks),
            ),
    );

    return target === undefined
        ? picks
        : picks.map((pick) =>
              movable.includes(pick) ? { ...pick, target } : pick,
          );
}

// The picks of this hour, and of the picked hours next to it without a gap.
function picksInBlock(
    picks: PickedHour[],
    date: string,
    hour: number,
): PickedHour[] {
    const isPickedHour = (hour: number) =>
        picksAt(picks, date, hour).length > 0;
    let first = hour;
    let last = hour;

    while (isPickedHour(first - 1)) {
        first--;
    }
    while (isPickedHour(last + 1)) {
        last++;
    }

    return picks.filter(
        (pick) => pick.date === date && pick.hour >= first && pick.hour <= last,
    );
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
