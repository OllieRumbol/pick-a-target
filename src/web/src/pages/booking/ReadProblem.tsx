import buttons from "@/styles/buttons.module.css";
import styles from "./ReadProblem.module.css";

const picktimeUrl = "https://www.picktime.com/thwac";

type ReadProblemProps = { title: string; text: string; onRetry: () => void };

// Takes the place of a grid when Picktime gave nothing to show in it.
export function ReadProblem({ title, text, onRetry }: ReadProblemProps) {
    return (
        <div className={styles.problem} role="alert">
            <h3>{title}</h3>
            <p>{text}</p>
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
