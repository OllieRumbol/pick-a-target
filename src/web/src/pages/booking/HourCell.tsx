import type { HourState } from "@/booking/hourState";
import type { GridHour } from "@/booking/picks";
import { halfTargetNames, type HalfTargetName } from "@/services/weekApi";
import styles from "./HourCell.module.css";
import { hourData } from "./useHourPicking";
import { hourLabel, longDayLabel } from "./weekText";

type HourCellProps = {
    date: string;
    hour: number;
    state: HourState;
};

// One hour of one day in week view. The grid handles the press.
export function HourCell({ date, hour, state }: HourCellProps) {
    const when = `${longDayLabel(date)}, ${hourLabel(hour)}`;
    const gridHour: GridHour = { date, hour, target: null };

    if (state.kind === "free") {
        const names = state.free.join(", ");
        return (
            <button
                className={`${styles.cell} ${styles.free}`}
                type="button"
                title={`Free: ${names}`}
                aria-label={`${when}, free targets ${names}`}
                aria-pressed={false}
                {...hourData(gridHour)}
            >
                <TargetBars free={state.free} />
            </button>
        );
    }

    if (state.kind === "mine") {
        const names = state.targets.join(", ");
        const spoken = state.targets.length === 1 ? "target" : "targets";
        return (
            <button
                className={`${styles.cell} ${styles.mine}`}
                type="button"
                aria-label={`${when}, your pick, ${spoken} ${names}`}
                aria-pressed={true}
                {...hourData(gridHour)}
            >
                {shortNames(state.targets)}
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

// The cell of a phone has room for two names, so 2a, 3a and 4b give "2a +2".
function shortNames(targets: HalfTargetName[]): string {
    return targets.length > 2
        ? `${targets[0]} +${targets.length - 1}`
        : targets.join(" ");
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
