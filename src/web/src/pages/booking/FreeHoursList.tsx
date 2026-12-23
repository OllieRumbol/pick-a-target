import { halfTargetNames, type Day } from "@/services/weekApi";
import { dayLabel, hoursText } from "./weekText";
import styles from "./FreeHoursList.module.css";

// The free hours of each day as plain text (task T3). T11 and T12 replace it with the grids.
export function FreeHoursList({ days }: { days: Day[] }) {
    return (
        <div className={styles.days}>
            {days.map((day) => (
                <DayText key={day.date} day={day} />
            ))}
        </div>
    );
}

function DayText({ day }: { day: Day }) {
    const headingId = `day-${day.date}`;

    return (
        <section aria-labelledby={headingId}>
            <h3 id={headingId}>{dayLabel(day.date)}</h3>
            {day.loaded ? (
                <ul>
                    {halfTargetNames.map((name) => (
                        <li key={name}>
                            {name}: {hoursText(day.free[name])}
                        </li>
                    ))}
                </ul>
            ) : (
                <p>{dayLabel(day.date)} didn’t load</p>
            )}
        </section>
    );
}
