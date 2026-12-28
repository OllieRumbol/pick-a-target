import { allHours, type LondonHour, type PickedHour } from "@/booking/hours";
import { targetState, type TargetState } from "@/booking/hourState";
import { halfTargetNames, type Day } from "@/services/weekApi";
import styles from "./DayGrid.module.css";
import { ReadProblem } from "./ReadProblem";
import { TargetCell } from "./TargetCell";
import { TargetPicture } from "./TargetPicture";
import type { HourPicking } from "./useHourPicking";
import { dayLabel, hourLabel } from "./weekText";

type DayGridProps = {
    date: string;
    // Undefined until the week has loaded.
    day: Day | undefined;
    now: LondonHour;
    picks: PickedHour[];
    picking: HourPicking;
    onRetry: () => void;
};

// The 8 half-targets across and hours down (design section 5).
export function DayGrid({
    date,
    day,
    now,
    picks,
    picking,
    onRetry,
}: DayGridProps) {
    if (day?.loaded === false) {
        return (
            <ReadProblem
                title={`${dayLabel(date)} didn’t load`}
                text="Try again, or pick another day."
                onRetry={onRetry}
            />
        );
    }

    return (
        <div className={styles.grid} {...picking}>
            <span />
            {[1, 2, 3, 4].map((target) => (
                <div key={target} className={styles.picture}>
                    <TargetPicture target={target} />
                </div>
            ))}
            <span />
            <div className={styles.heads}>
                <span />
                {halfTargetNames.map((name) => (
                    <span key={name} className={styles.head}>
                        {name}
                    </span>
                ))}
                <span className={styles.head}>
                    <b className={styles.countWord}>Booked</b>
                    <i
                        className={styles.countSquare}
                        role="img"
                        aria-label="Booked"
                    />
                </span>
            </div>
            {allHours.map((hour) => (
                <HourRow
                    key={hour}
                    date={date}
                    hour={hour}
                    states={halfTargetNames.map((name) =>
                        targetState(day, date, hour, name, now, picks),
                    )}
                />
            ))}
        </div>
    );
}

type HourRowProps = {
    date: string;
    hour: number;
    // In the order of the half-targets.
    states: TargetState[];
};

function HourRow({ date, hour, states }: HourRowProps) {
    // Nothing to count while the week loads, or when the hour has passed.
    const isCounted = states.every(
        (state) => state !== "loading" && state !== "past",
    );
    const booked = states.filter((state) => state === "booked").length;

    return (
        <div className={styles.row}>
            <span className={styles.hour}>{hourLabel(hour)}</span>
            {halfTargetNames.map((name, index) => (
                <TargetCell
                    key={name}
                    date={date}
                    hour={hour}
                    target={name}
                    state={states[index]}
                />
            ))}
            <span
                className={
                    booked > 5 ? `${styles.count} ${styles.busy}` : styles.count
                }
            >
                {isCounted ? booked : ""}
            </span>
        </div>
    );
}
