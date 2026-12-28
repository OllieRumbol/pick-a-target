import { useRef, type MouseEvent, type PointerEvent } from "react";
import type { GridHour } from "@/booking/picks";
import type { HalfTargetName } from "@/services/weekApi";

type Actions = {
    isPicked: (hour: GridHour) => boolean;
    // Picks these hours, or unpicks them.
    onPick: (hours: GridHour[], pick: boolean) => void;
};

// Goes on the element of the grid.
export type HourPicking = ReturnType<typeof useHourPicking>;

type Point = { x: number; y: number };

// Less than the height and the width of an hour.
const stepPx = 8;

// Picks hours in a grid (design section 6). A mouse drags over hours. A finger taps them, so
// that the page still scrolls. The keyboard presses them. The result goes on the grid, and
// `hourData` on each hour.
export function useHourPicking({ isPicked, onPick }: Actions) {
    const drag = useRef<{ pick: boolean; from: Point | null } | null>(null);
    const usesMouse = useRef(false);

    function onPointerDown(event: PointerEvent) {
        usesMouse.current = event.pointerType === "mouse";
        const hour = hourOf(event.target);
        if (!usesMouse.current || event.button !== 0 || hour === null) {
            return;
        }

        // A drag from a picked hour unpicks.
        const pick = !isPicked(hour);
        drag.current = { pick, from: pointOf(event) };
        // On the window, because the button can come up outside the grid.
        window.addEventListener("pointerup", () => (drag.current = null), {
            once: true,
        });
        onPick([hour], pick);
    }

    function onPointerMove(event: PointerEvent) {
        // The browser does not always say that the button came up, such as after a menu.
        if (event.buttons === 0) {
            drag.current = null;
        }
        if (drag.current === null) {
            return;
        }

        const { pick, from } = drag.current;
        const to = pointOf(event);
        drag.current.from = to;
        const hours = hoursBetween(from ?? to, to).filter(
            (hour) => isPicked(hour) !== pick,
        );
        if (hours.length > 0) {
            onPick(hours, pick);
        }
    }

    function onPointerLeave(event: PointerEvent) {
        // A fast mouse can cross the last hours on its way out.
        onPointerMove(event);
        // The way back into the grid can be somewhere else.
        if (drag.current !== null) {
            drag.current.from = null;
        }
    }

    function onClick(event: MouseEvent) {
        const hour = hourOf(event.target);
        // The mouse has picked already. A press of a key has no clicks to count.
        const isMouseClick = usesMouse.current && event.detail > 0;
        if (hour !== null && !isMouseClick) {
            onPick([hour], !isPicked(hour));
        }
    }

    return { onPointerDown, onPointerMove, onPointerLeave, onClick };
}

// What the grid needs to know about the button of an hour.
export function hourData({ date, hour, target }: GridHour) {
    return {
        "data-date": date,
        "data-hour": hour,
        "data-target": target ?? undefined,
    };
}

// Null for a place with no hour, and for an hour that cannot be pressed.
function hourOf(element: EventTarget | null): GridHour | null {
    const button =
        element instanceof Element
            ? element.closest<HTMLButtonElement>("button[data-hour]")
            : null;
    if (button === null || button.disabled) {
        return null;
    }

    const { date, hour, target } = button.dataset;
    return {
        date: date!,
        hour: Number(hour),
        target: (target as HalfTargetName | undefined) ?? null,
    };
}

function pointOf({ clientX, clientY }: PointerEvent): Point {
    return { x: clientX, y: clientY };
}

// The hours on the line between two points. A fast mouse skips over hours, so looking only at
// where it is now would miss some.
function hoursBetween(from: Point, to: Point): GridHour[] {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(distance / stepPx));
    const hours = new Map<Element, GridHour>();

    for (let step = 1; step <= steps; step++) {
        const x = from.x + ((to.x - from.x) * step) / steps;
        const y = from.y + ((to.y - from.y) * step) / steps;
        const element = document.elementFromPoint(x, y);
        const hour = hourOf(element);
        if (element !== null && hour !== null) {
            hours.set(element, hour);
        }
    }

    return [...hours.values()];
}
