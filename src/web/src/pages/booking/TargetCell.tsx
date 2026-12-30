import type { TargetState } from "@/booking/hourState";
import type { HalfTargetName } from "@/services/weekApi";
import styles from "./HourCell.module.css";
import { hourData } from "./useHourPicking";
import { hourLabel, longDayLabel } from "./weekText";

type TargetCellProps = {
    date: string;
    hour: number;
    target: HalfTargetName;
    state: TargetState;
};

// One hour on one half-target in day view. The grid handles the press.
export function TargetCell({ date, hour, target, state }: TargetCellProps) {
    const canPress = state === "free" || state === "mine";
    const spoken = state === "mine" ? "your pick" : state;

    return (
        <button
            className={`${styles.cell} ${styles[state]}`}
            type="button"
            disabled={!canPress}
            aria-label={`Target ${target}, ${longDayLabel(date)}, ${hourLabel(hour)}, ${spoken}`}
            aria-pressed={canPress ? state === "mine" : undefined}
            {...hourData({ date, hour, target })}
        />
    );
}
