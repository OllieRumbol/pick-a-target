import styles from "./Key.module.css";

// What the bars and the colours in week view mean (design section 5).
export function WeekKey() {
    return (
        <div className={styles.key}>
            <div className={styles.legend}>
                <div className={styles.targets} aria-hidden="true">
                    {[1, 2, 3, 4].map((target) => (
                        <div key={target} className={styles.pair}>
                            <span className={styles.bars}>
                                <i
                                    className={
                                        target === 3 ? styles.booked : undefined
                                    }
                                />
                                <i />
                            </span>
                            <b>{target}</b>
                        </div>
                    ))}
                </div>
                <div className={styles.words}>
                    <p>Each pair of bars is one target.</p>
                    <p>Left bar a, right bar b.</p>
                </div>
            </div>
            <span className={styles.item}>
                <i className={styles.bar} />
                Free
            </span>
            <span className={styles.item}>
                <i className={`${styles.bar} ${styles.booked}`} />
                Booked, like 3a here
            </span>
            <span className={styles.item}>
                <i className={`${styles.square} ${styles.pick}`} />
                Your pick
            </span>
        </div>
    );
}
