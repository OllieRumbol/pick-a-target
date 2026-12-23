import type { HourState } from "@/booking/hourState";
import { halfTargetNames, type HalfTargetName } from "@/services/weekApi";
import styles from "./HourCell.module.css";

type HourCellProps = {
    state: HourState;
    // The day and the hour, such as "Tuesday 22 December, 17:00".
    when: string;
};

// One hour of one day in week view. T13 makes a press pick the hour.
export function HourCell({ state, when }: HourCellProps) {
    if (state.kind === "free") {
        const names = state.free.join(", ");
        return (
            <button
                className={`${styles.cell} ${styles.free}`}
                type="button"
                title={`Free: ${names}`}
                aria-label={`${when}, free targets ${names}`}
            >
                <TargetBars free={state.free} />
            </button>
        );
    }

    const { text, spoken } = words[state.kind];
    return (
        <button
            className={`${styles.cell} ${styles[state.kind]}`}
            type="button"
            disabled
            aria-label={`${when}, ${spoken}`}
        >
            {text}
        </button>
    );
}

const words = {
    past: { text: "", spoken: "past" },
    loading: { text: "", spoken: "loading" },
    notLoaded: { text: "?", spoken: "not loaded" },
    full: { text: "Full", spoken: "full" },
};

// One bar for each half-target, in pairs. The label of the cell says the same in words.
function TargetBars({ free }: { free: HalfTargetName[] }) {
    return (
        <span className={styles.bars}>
            {halfTargetNames.map((name) => (
                <i
                    key={name}
                    className={free.includes(name) ? undefined : styles.booked}
                />
            ))}
        </span>
    );
}
