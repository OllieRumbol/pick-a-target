import styles from "./DayButtons.module.css";
import { dayOfMonth, shortWeekday } from "./weekText";

type DayButtonsProps = {
    dates: string[];
    shownDate: string;
    onOpenDay: (date: string) => void;
};

// One button for each day, over the grid in day view (design section 4).
export function DayButtons({ dates, shownDate, onOpenDay }: DayButtonsProps) {
    return (
        <div className={styles.days} role="group" aria-label="Days">
            {dates.map((date) => (
                <button
                    key={date}
                    type="button"
                    aria-pressed={date === shownDate}
                    onClick={() => onOpenDay(date)}
                >
                    {shortWeekday(date)} <b>{dayOfMonth(date)}</b>
                </button>
            ))}
        </div>
    );
}
