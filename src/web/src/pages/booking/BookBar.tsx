import buttons from "@/styles/buttons.module.css";
import layout from "@/styles/layout.module.css";
import styles from "./BookBar.module.css";

// Stays at the bottom of the screen. T13 adds the picks, and T15 the booking.
export function BookBar({ message }: { message: string }) {
    return (
        <footer className={styles.bar}>
            <div className={`${layout.wrap} ${styles.row}`}>
                {/* Always on the page, so a screen reader says when the text changes. */}
                <p className={styles.message} role="status">
                    {message}
                </p>
                <button className={buttons.filled} type="button" disabled>
                    Book
                </button>
            </div>
        </footer>
    );
}
