// The words for days and hours. The dates are London dates, so they are read as they are,
// without the device's time zone.

type DatePart = "weekday" | "month";

// "2026-12-23" gives "Wed 23".
export function dayLabel(date: string): string {
    return `${datePart(date, "weekday", "short")} ${dayOfMonth(date)}`;
}

// "2026-12-23" gives "Wednesday 23 December".
export function longDayLabel(date: string): string {
    return `${datePart(date, "weekday", "long")} ${dayAndMonth(date)}`;
}

// "20 to 27 December", or "27 December to 3 January" for a week in two months.
export function weekLabel(dates: string[]): string {
    const first = dates[0];
    const last = dates[dates.length - 1];
    const isOneMonth =
        datePart(first, "month", "long") === datePart(last, "month", "long");

    const from = isOneMonth ? dayOfMonth(first) : dayAndMonth(first);
    return `${from} to ${dayAndMonth(last)}`;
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

function dayAndMonth(date: string): string {
    return `${dayOfMonth(date)} ${datePart(date, "month", "long")}`;
}

function dayOfMonth(date: string): number {
    return Number(date.split("-")[2]);
}

function datePart(
    date: string,
    part: DatePart,
    length: "short" | "long",
): string {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(
        "en-GB",
        { [part]: length, timeZone: "UTC" },
    );
}
