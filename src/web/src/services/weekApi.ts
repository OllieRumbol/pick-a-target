// The call to read the week, in the form in plan section 3.3.

export const halfTargetNames = [
    "1a",
    "1b",
    "2a",
    "2b",
    "3a",
    "3b",
    "4a",
    "4b",
] as const;

export type HalfTargetName = (typeof halfTargetNames)[number];

export type Day =
    | { date: string; loaded: true; free: Record<HalfTargetName, number[]> }
    | { date: string; loaded: false; free: null };

export type Week = { days: Day[] };

export class WeekReadError extends Error {
    constructor(status: number) {
        super(`The week could not be read. HTTP ${status}.`);
        this.name = "WeekReadError";
    }
}

export class NoDayLoadedError extends Error {
    constructor() {
        super("Picktime gave no day of the week.");
        this.name = "NoDayLoadedError";
    }
}

// Azure stops an API call after 45 seconds (plan section 4.3).
export const readTimeoutMs = 45_000;

// `freshDates` are the days to read from Picktime itself, and not from the shared copy.
export async function fetchWeek(
    signal: AbortSignal,
    freshDates: string[] = [],
): Promise<Week> {
    const query = freshDates.length > 0 ? `?fresh=${freshDates.join(",")}` : "";
    const response = await fetch(`/api/week${query}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(readTimeoutMs)]),
    });

    if (!response.ok) {
        throw new WeekReadError(response.status);
    }

    const week = (await response.json()) as Week;

    // The status is 200 even when no day loaded (plan section 3.3).
    if (!week.days.some((day) => day.loaded)) {
        throw new NoDayLoadedError();
    }

    return week;
}
