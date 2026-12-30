import { useEffect, useId, useRef } from "react";
import buttons from "@/styles/buttons.module.css";
import styles from "./BookingDialog.module.css";
import {
    bookingHourLabel,
    bookingNotes,
    bookingTitle,
    hasEnded,
    isAllBooked,
    statusLabel,
} from "./bookingText";
import type { Booking, HourStatus } from "./useBooking";

type BookingDialogProps = { booking: Booking; onDone: () => void };

// The pop-up that shows how each hour goes (design section 7). It cannot be closed while it
// books.
export function BookingDialog({ booking, onDone }: BookingDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const currentRowRef = useRef<HTMLLIElement>(null);
    const doneRef = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    const isOver = hasEnded(booking);
    const currentIndex = booking.hours.findIndex(
        ({ status }) => status === "sending",
    );

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog !== null && !dialog.open) {
            dialog.showModal();
            // Else the browser goes to the list, which is only a place to scroll.
            dialog.focus({ preventScroll: true });
        }
    }, []);

    useEffect(() => {
        currentRowRef.current?.scrollIntoView({ block: "nearest" });
    }, [currentIndex]);

    useEffect(() => {
        if (isOver) {
            doneRef.current?.focus();
        }
    }, [isOver]);

    return (
        <dialog
            ref={dialogRef}
            className={styles.dialog}
            aria-labelledby={titleId}
            tabIndex={-1}
            // The attribute is needed because Chrome closes on a second Esc, whatever the event
            // says. The event is for older browsers, which do not know the attribute.
            closedby={isOver ? "closerequest" : "none"}
            onCancel={(event) => {
                if (!isOver) {
                    event.preventDefault();
                }
            }}
            // After Done, and after Esc.
            onClose={onDone}
        >
            <h2 id={titleId} aria-live="polite">
                {isOver && isAllBooked(booking) && (
                    <span className={styles.tick} aria-hidden="true">
                        ✓
                    </span>
                )}
                <span>{bookingTitle(booking)}</span>
            </h2>
            {/* The keyboard can scroll a long list. */}
            <ul aria-labelledby={titleId} tabIndex={0}>
                {booking.hours.map(({ pick, status }, index) => {
                    const label = bookingHourLabel(pick);
                    return (
                        <li
                            key={label}
                            ref={index === currentIndex ? currentRowRef : null}
                            className={rowClass(status)}
                        >
                            <span>{label}</span>
                            <span>{statusLabel(status)}</span>
                        </li>
                    );
                })}
            </ul>
            <div className={styles.notes} aria-live="polite">
                {bookingNotes(booking).map((note) => (
                    <p key={note}>{note}</p>
                ))}
            </div>
            {isOver && (
                <button
                    ref={doneRef}
                    className={buttons.filled}
                    type="button"
                    onClick={() => dialogRef.current?.close()}
                >
                    Done
                </button>
            )}
        </dialog>
    );
}

function rowClass(status: HourStatus): string | undefined {
    switch (status) {
        case "waiting":
        case "sending":
            return undefined;
        case "booked":
            return styles.booked;
        case "notKnown":
            return styles.notKnown;
        default:
            return styles.failed;
    }
}
