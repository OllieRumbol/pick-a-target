// How the app chooses a half-target (spec section 6.3, and the design, section 6).

import { halfTargetNames, type HalfTargetName } from "@/services/weekApi";
import {
    isFree,
    picksAt,
    type LoadedDay,
    type LondonHour,
    type PickedHour,
    type YourTarget,
} from "./hours";

type Situation = {
    day: LoadedDay;
    now: LondonHour;
    picks: PickedHour[];
    yourTarget: YourTarget;
};

// Chooses the half-target for one hour in week view. Gives null when none is free.
export function chooseHalfTarget(
    situation: Situation,
    hour: number,
): HalfTargetName | null {
    const { day, now, picks, yourTarget } = situation;
    const freeTargets = halfTargetNames.filter((target) =>
        isFree(day, target, hour, now, picks),
    );

    if (freeTargets.length === 0) {
        return null;
    }

    // 1. The half-target of the hour before or after, so a run stays on one target.
    for (const nextHour of [hour - 1, hour + 1]) {
        const picksNextToIt = picksAt(picks, day.date, nextHour);
        const sameTarget = freeTargets.find((target) =>
            picksNextToIt.some((pick) => pick.target === target),
        );

        if (sameTarget) {
            return sameTarget;
        }
    }

    // 2. Your target.
    if (yourTarget !== "Any" && freeTargets.includes(yourTarget)) {
        return yourTarget;
    }

    // 3. The one that is free for the most time around this hour.
    const hoursAround = [hour - 2, hour - 1, hour + 1, hour + 2];
    return mostFreeTarget(situation, freeTargets, hoursAround);
}

// Chooses the half-target that is free for the most of these hours. When several are
// equal, Your target comes first, then the first in the order 1a to 4b. With Any, it is
// one of them at random, so that new archers are not all sent to the same target.
export function mostFreeTarget(
    situation: Situation,
    targets: readonly HalfTargetName[],
    hours: number[],
): HalfTargetName {
    const { day, now, picks, yourTarget } = situation;
    const countFree = (target: HalfTargetName) =>
        hours.filter((hour) => isFree(day, target, hour, now, picks)).length;

    const highestCount = Math.max(...targets.map(countFree));
    const equallyFree = targets.filter(
        (target) => countFree(target) === highestCount,
    );

    if (yourTarget === "Any") {
        return equallyFree[Math.floor(Math.random() * equallyFree.length)];
    }

    return equallyFree.includes(yourTarget) ? yourTarget : equallyFree[0];
}
