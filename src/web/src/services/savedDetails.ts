// The archer's details, saved in this browser only (plan section 3.3).

import type { YourTarget } from "@/booking/hours";
import { halfTargetNames } from "@/services/weekApi";

export type Details = {
    firstName: string;
    lastName: string;
    email: string;
    target: YourTarget;
};

export const emptyDetails: Details = {
    firstName: "",
    lastName: "",
    email: "",
    target: "Any",
};

const storageKey = "pick-a-target.details";

// Null when nothing is saved, when the value cannot be read, or when the browser does not
// allow saving. Reading `localStorage` can throw.
export function loadDetails(): Details | null {
    try {
        const text = localStorage.getItem(storageKey);
        const value: unknown = text === null ? null : JSON.parse(text);
        return isDetails(value) ? value : null;
    } catch {
        return null;
    }
}

// False when the browser does not allow saving, so that the page does not say "saved".
export function saveDetails(details: Details): boolean {
    try {
        localStorage.setItem(storageKey, JSON.stringify(details));
        return true;
    } catch {
        return false;
    }
}

export function clearDetails(): void {
    try {
        localStorage.removeItem(storageKey);
    } catch {
        // The browser does not allow saving, so there is nothing to clear.
    }
}

function isDetails(value: unknown): value is Details {
    if (typeof value !== "object" || value === null) {
        return false;
    }

    const { firstName, lastName, email, target } = value as Record<
        string,
        unknown
    >;

    return (
        typeof firstName === "string" &&
        typeof lastName === "string" &&
        typeof email === "string" &&
        isYourTarget(target)
    );
}

function isYourTarget(value: unknown): value is YourTarget {
    return (
        value === "Any" ||
        (halfTargetNames as readonly unknown[]).includes(value)
    );
}
