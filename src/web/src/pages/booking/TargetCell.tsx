import type { TargetState } from "@/booking/hourState";
import styles from "./HourCell.module.css";

type TargetCellProps = {
    state: TargetState;
    // The half-target, the day and the hour, such as "Target 1a, Tuesday 22 December, 17:00".
    what: string;
};

// One hour on one half-target in day view. T13 makes a press pick the hour.
export function TargetCell({ state, what }: TargetCellProps) {
    return (
        <button
            className={`${styles.cell} ${styles[state]}`}
            type="button"
            disabled={state !== "free"}
            aria-label={`${what}, ${state}`}
        />
    );
}
