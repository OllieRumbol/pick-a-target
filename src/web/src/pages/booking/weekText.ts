// The words for days and hours. The dates are London dates, so they are read as they are,
// without the device's time zone.

type DatePart = "weekday" | "month";

// "2026-12-23" gives "Wed 23".
export function dayLabel(date: string): string {
    return `${shortWeekday(date)} ${dayOfMonth(date)}`;
}

// "2026-12-23" gives "Wed 23 Dec".
export function dayMonthLabel(date: string): string {
    return `${dayLabel(date)} ${datePart(date, "month", "short")}`;
}

// "2026-12-23" gives "Wed".
export function shortWeekday(date: string): string {
    return datePart(date, "weekday", "short");
}

// "2026-12-03" gives 3.
export function dayOfMonth(date: string): number {
    return Number(date.split("-")[2]);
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

// 7 gives "07:00".
export function hourLabel(hour: number): string {
    return `${String(hour).padStart(2, "0")}:00`;
}

// 1 gives "1 hour", and 6 gives "6 hours".
export function hourCount(hours: number): string {
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

// ["Wed 23", "Thu 24", "Fri 25"] gives "Wed 23, Thu 24 and Fri 25".
export function joinWords(words: string[]): string {
    if (words.length < 2) {
        return words.join("");
    }
    return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function dayAndMonth(date: string): string {
    return `${dayOfMonth(date)} ${datePart(date, "month", "long")}`;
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
