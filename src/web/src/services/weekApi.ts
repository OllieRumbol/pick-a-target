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

export async function fetchWeek(signal: AbortSignal): Promise<Week> {
    const response = await fetch("/api/week", { signal });

    if (!response.ok) {
        throw new WeekReadError(response.status);
    }

    return (await response.json()) as Week;
}
