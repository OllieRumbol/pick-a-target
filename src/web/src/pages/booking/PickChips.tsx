import type { MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { Run } from "@/booking/runs";
import styles from "./PickChips.module.css";
import { dayLabel, hourLabel, longDayLabel } from "./weekText";

type PickChipsProps = {
    runs: Run[];
    onRemove: (run: Run) => void;
    onClear: () => void;
    // Moves the keyboard to a place that stays, when the last chip goes.
    onLastGone: () => void;
};

// The picks in the Book bar, one chip for each run of hours (design section 6).
export function PickChips({
    runs,
    onRemove,
    onClear,
    onLastGone,
}: PickChipsProps) {
    function remove(run: Run, event: MouseEvent) {
        const chip = event.currentTarget.closest("li");
        const nextChip =
            chip?.nextElementSibling ?? chip?.previousElementSibling;
        // At once, so that the row scrolls to where the next chip is without this one.
        flushSync(() => onRemove(run));
        // The pressed button has gone, so the keyboard needs a new place.
        if (nextChip) {
            nextChip.querySelector("button")?.focus();
        } else {
            onLastGone();
        }
    }

    function clear() {
        flushSync(onClear);
        onLastGone();
    }

    return (
        <div className={styles.picked}>
            <ul className={styles.chips} aria-label="Your picks">
                {runs.map((run) => {
                    const { date, target, from, to } = run;
                    const hours = `${hourLabel(from)} to ${hourLabel(to)}`;
                    return (
                        <li
                            key={`${date} ${target} ${from}`}
                            className={styles.chip}
                        >
                            {`${dayLabel(date)}, ${target}, ${hours}`}
                            <button
                                type="button"
                                aria-label={`Remove ${longDayLabel(date)}, target ${target}, ${hours}`}
                                onClick={(event) => remove(run, event)}
                            >
                                ×
                            </button>
                        </li>
                    );
                })}
            </ul>
            <button
                className={styles.clear}
                type="button"
                aria-label="Clear all your picks"
                onClick={clear}
            >
                Clear
            </button>
        </div>
    );
}
