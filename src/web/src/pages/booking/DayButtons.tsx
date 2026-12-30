import styles from "./DayButtons.module.css";
import { dayOfMonth, shortWeekday } from "./weekText";

type DayButtonsProps = {
    dates: string[];
    pressedDates: string[];
    onPress: (date: string) => void;
};

// One button for each day: over the grid in day view, and in "Add hours by day and time"
// (design section 4).
export function DayButtons({ dates, pressedDates, onPress }: DayButtonsProps) {
    return (
        <div className={styles.days} role="group" aria-label="Days">
            {dates.map((date) => (
                <button
                    key={date}
                    type="button"
                    aria-pressed={pressedDates.includes(date)}
                    onClick={() => onPress(date)}
                >
                    {shortWeekday(date)} <b>{dayOfMonth(date)}</b>
                </button>
            ))}
        </div>
    );
}
