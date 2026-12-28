import styles from "./Key.module.css";

// What the colours in day view mean (design section 5).
export function DayKey() {
    return (
        <div className={styles.key}>
            <span className={styles.item}>
                <i className={`${styles.square} ${styles.free}`} />
                Free
            </span>
            <span className={styles.item}>
                <i className={`${styles.square} ${styles.striped}`} />
                Booked
            </span>
            <span className={styles.item}>
                <i className={`${styles.square} ${styles.pick}`} />
                Your pick
            </span>
            <span className={styles.item}>
                <i className={`${styles.square} ${styles.past}`} />
                Past
            </span>
        </div>
    );
}
