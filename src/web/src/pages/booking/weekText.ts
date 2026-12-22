// Plain text for the bare page. Phase 3 replaces it with the design.

// "2026-12-23" gives "Wed 23". The date is a London date, so it is read as it is,
// without the device's time zone.
export function dayLabel(date: string): string {
    const [year, month, day] = date.split("-").map(Number);
    const weekday = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(
        "en-GB",
        {
            weekday: "short",
            timeZone: "UTC",
        },
    );
    return `${weekday} ${day}`;
}

// [7, 17] gives "07:00, 17:00".
export function hoursText(hours: number[]): string {
    if (hours.length === 0) {
        return "no free hours";
    }
    return hours
        .map((hour) => `${String(hour).padStart(2, "0")}:00`)
        .join(", ");
}
