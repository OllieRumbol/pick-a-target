import { allHours, type LondonHour } from "@/booking/hours";
import { hourState } from "@/booking/hourState";
import type { Week } from "@/services/weekApi";
import { HourCell } from "./HourCell";
import styles from "./WeekGrid.module.css";
import {
    dayLabel,
    dayOfMonth,
    hourLabel,
    longDayLabel,
    shortWeekday,
} from "./weekText";

type WeekGridProps = {
    dates: string[];
    // Undefined until the week has loaded.
    week: Week | undefined;
    now: LondonHour;
    onOpenDay: (date: string) => void;
};

// Days across and hours down (design section 5).
export function WeekGrid({ dates, week, now, onOpenDay }: WeekGridProps) {
    return (
        <div className={styles.grid}>
            <div className={styles.days}>
                <span />
                {dates.map((date) => (
                    <button
                        key={date}
                        className={styles.day}
                        type="button"
                        // The words on the button, so that an archer can say them to press it.
                        aria-label={`Open ${dayLabel(date)}`}
                        onClick={() => onOpenDay(date)}
                    >
                        {shortWeekday(date)} <b>{dayOfMonth(date)}</b>
                    </button>
                ))}
            </div>
            {allHours.map((hour) => (
                <HourRow key={hour} hour={hour}>
                    {dates.map((date) => (
                        <HourCell
                            key={date}
                            state={hourState(
                                week?.days.find((day) => day.date === date),
                                date,
                                hour,
                                now,
                            )}
                            when={`${longDayLabel(date)}, ${hourLabel(hour)}`}
                        />
                    ))}
                </HourRow>
            ))}
        </div>
    );
}

function HourRow({
    hour,
    children,
}: {
    hour: number;
    children: React.ReactNode;
}) {
    return (
        <>
            <span className={styles.hour}>{hourLabel(hour)}</span>
            {children}
        </>
    );
}
