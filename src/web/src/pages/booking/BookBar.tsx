import type { RefObject } from "react";
import type { PickedHour } from "@/booking/hours";
import { findDayOverLimit, joinRuns, type Run } from "@/booking/runs";
import buttons from "@/styles/buttons.module.css";
import layout from "@/styles/layout.module.css";
import styles from "./BookBar.module.css";
import { PickChips } from "./PickChips";
import { hourCount, longDayLabel } from "./weekText";

type BookBarProps = {
    // What the bar says while nothing is picked.
    message: string;
    // What to put right before booking. Empty when there is nothing.
    problem: string;
    // Which picks have gone. Empty when none have.
    goneMessage: string;
    messageRef: RefObject<HTMLParagraphElement | null>;
    picks: PickedHour[];
    // The form with the archer's details, which the Book button sends.
    formId: string;
    onRemove: (run: Run) => void;
    onClear: () => void;
};

// Stays at the bottom of the screen.
export function BookBar({
    message,
    problem,
    goneMessage,
    messageRef,
    picks,
    formId,
    onRemove,
    onClear,
}: BookBarProps) {
    const hasPicks = picks.length > 0;
    const position = hasPicks ? styles.note : styles.message;
    // A pick that has gone comes first. The marks on the fields stay.
    const isError = problem !== "" && goneMessage === "";

    return (
        <footer className={styles.bar}>
            <div className={`${layout.wrap} ${styles.row}`}>
                {/* Always on the page, so a screen reader says when the text changes. */}
                <p
                    ref={messageRef}
                    className={
                        isError ? `${position} ${styles.error}` : position
                    }
                    role="status"
                    tabIndex={-1}
                    // The page keeps more space for the bar (global.css).
                    data-gone={goneMessage === "" ? undefined : true}
                >
                    {goneMessage ||
                        problem ||
                        (hasPicks ? limitWarning(picks) : message)}
                </p>
                {hasPicks && (
                    <PickChips
                        runs={joinRuns(picks)}
                        onRemove={onRemove}
                        onClear={onClear}
                        onLastGone={() => messageRef.current?.focus()}
                    />
                )}
                <button
                    className={buttons.filled}
                    type="submit"
                    form={formId}
                    disabled={!hasPicks}
                >
                    {hasPicks ? `Book ${hourCount(picks.length)}` : "Book"}
                </button>
            </div>
        </footer>
    );
}

// The club asks for this, and the archer can still book (spec section 6.3 rule 6).
function limitWarning(picks: PickedHour[]): string {
    const date = findDayOverLimit(picks);
    return date === null
        ? ""
        : `${longDayLabel(date)} has more than 3 hours at a time, counting all targets. The club asks for 3-hour blocks. You can still book.`;
}
