import buttons from "@/styles/buttons.module.css";
import styles from "./PicktimeDown.module.css";

const picktimeUrl = "https://www.picktime.com/thwac";

// Takes the place of the grid when no day could be read.
export function PicktimeDown({ onRetry }: { onRetry: () => void }) {
    return (
        <div className={styles.problem} role="alert">
            <h3>Picktime isn’t answering</h3>
            <p>
                This page can’t show what’s free or book anything without it.
                Try again in a minute.
            </p>
            <div className={styles.choices}>
                <button
                    className={buttons.filled}
                    type="button"
                    onClick={onRetry}
                >
                    Try again
                </button>
                <a
                    className={buttons.outline}
                    href={picktimeUrl}
                    target="_blank"
                    rel="noopener"
                >
                    Open Picktime
                </a>
            </div>
        </div>
    );
}
