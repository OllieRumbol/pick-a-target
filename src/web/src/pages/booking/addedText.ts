// The message of "Add hours by day and time" (design section 6).

import type { AddedDay } from "@/booking/addHours";
import type { YourTarget } from "@/booking/hours";
import { dayLabel, hourLabel, joinWords } from "./weekText";

// Such as "Added 2 hours. Sat 26: on 1a, as 2b is booked."
export function addedText(days: AddedDay[], yourTarget: YourTarget): string {
    const hours = days.flatMap((day) => day.added).length;
    const total =
        hours === 0
            ? "Nothing added."
            : `Added ${hours} ${hours === 1 ? "hour" : "hours"}.`;
    const notes = days.map((day) => dayNote(day, yourTarget));

    return [total, ...notes].filter((text) => text !== "").join(" ");
}

// Empty when the day went as the archer asked.
function dayNote(day: AddedDay, yourTarget: YourTarget): string {
    if (!day.loaded) {
        return `${dayLabel(day.date)} didn’t load.`;
    }

    const parts = [
        targetsPart(day, yourTarget),
        hoursPart(day.full, "is full", "are full"),
        hoursPart(day.past, "has passed", "have passed"),
    ].filter((part) => part !== "");

    return parts.length === 0
        ? ""
        : `${dayLabel(day.date)}: ${parts.join(", ")}.`;
}

function targetsPart({ added }: AddedDay, yourTarget: YourTarget): string {
    const targets = [...new Set(added.map((pick) => pick.target))];
    const names = joinWords(targets);

    if (
        targets.length > 0 &&
        yourTarget !== "Any" &&
        !targets.includes(yourTarget)
    ) {
        return `on ${names}, as ${yourTarget} is booked`;
    }
    return targets.length > 1 ? `on ${names}` : "";
}

function hoursPart(hours: number[], one: string, several: string): string {
    if (hours.length === 0) {
        return "";
    }
    return `${joinWords(hours.map(hourLabel))} ${hours.length === 1 ? one : several}`;
}
