import buttons from "@/styles/buttons.module.css";
import styles from "./RetryLine.module.css";

type RetryLineProps = { text: string; onRetry: () => void };

// A line over the grid that says what is missing or old.
export function RetryLine({ text, onRetry }: RetryLineProps) {
    return (
        <div className={styles.line} role="alert">
            <span>{text}</span>
            <button className={buttons.outline} type="button" onClick={onRetry}>
                Try again
            </button>
        </div>
    );
}
