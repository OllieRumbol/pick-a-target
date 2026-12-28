import { useRef } from "react";
import type { PickedHour } from "@/booking/hours";
import { findDayOverLimit, joinRuns, type Run } from "@/booking/runs";
import buttons from "@/styles/buttons.module.css";
import layout from "@/styles/layout.module.css";
import styles from "./BookBar.module.css";
import { PickChips } from "./PickChips";
import { longDayLabel } from "./weekText";

type BookBarProps = {
    // What the bar says while nothing is picked.
    message: string;
    picks: PickedHour[];
    onRemove: (run: Run) => void;
    onClear: () => void;
};

// Stays at the bottom of the screen. T15 makes the Book button book.
export function BookBar({ message, picks, onRemove, onClear }: BookBarProps) {
    const statusRef = useRef<HTMLParagraphElement>(null);
    const hasPicks = picks.length > 0;

    return (
        <footer className={styles.bar}>
            <div className={`${layout.wrap} ${styles.row}`}>
                {/* Always on the page, so a screen reader says when the text changes. */}
                <p
                    ref={statusRef}
                    className={hasPicks ? styles.note : styles.message}
                    role="status"
                    tabIndex={-1}
                >
                    {hasPicks ? limitWarning(picks) : message}
                </p>
                {hasPicks && (
                    <PickChips
                        runs={joinRuns(picks)}
                        onRemove={onRemove}
                        onClear={onClear}
                        onLastGone={() => statusRef.current?.focus()}
                    />
                )}
                <button
                    className={buttons.filled}
                    type="button"
                    disabled={!hasPicks}
                >
                    {bookLabel(picks.length)}
                </button>
            </div>
        </footer>
    );
}

function bookLabel(hours: number): string {
    if (hours === 0) {
        return "Book";
    }
    return hours === 1 ? "Book 1 hour" : `Book ${hours} hours`;
}

// The club asks for this, and the archer can still book (spec section 6.3 rule 6).
function limitWarning(picks: PickedHour[]): string {
    const date = findDayOverLimit(picks);
    return date === null
        ? ""
        : `${longDayLabel(date)} has more than 3 hours at a time, counting all targets. The club asks for 3-hour blocks. You can still book.`;
}
