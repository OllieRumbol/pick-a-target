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
    const shownRowRef = useRef<HTMLLIElement>(null);
    const doneRef = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    const isOver = hasEnded(booking);
    const shownIndex = isOver
        ? firstToLookAt(booking)
        : booking.hours.findIndex(({ status }) => status === "sending");

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog !== null && !dialog.open) {
            openPopUp(dialog);
        }
    }, []);

    useEffect(() => {
        shownRowRef.current?.scrollIntoView({ block: "nearest" });
    }, [shownIndex, isOver]);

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
            // says. The two events are for older browsers, which do not know the attribute.
            closedby={isOver ? "closerequest" : "none"}
            onCancel={(event) => {
                if (!isOver) {
                    event.preventDefault();
                }
            }}
            // After Done, and after Esc.
            onClose={(event) => {
                if (isOver) {
                    onDone();
                } else {
                    openPopUp(event.currentTarget);
                }
            }}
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
                            ref={index === shownIndex ? shownRowRef : null}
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

// The first hour that is not booked, because the archer may want to pick another one. The top
// of the list when every hour is booked.
function firstToLookAt({ hours }: Booking): number {
    return Math.max(
        0,
        hours.findIndex(({ status }) => status !== "booked"),
    );
}

function openPopUp(dialog: HTMLDialogElement) {
    dialog.showModal();
    // Else the browser goes to the list, which is only a place to scroll.
    dialog.focus({ preventScroll: true });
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
