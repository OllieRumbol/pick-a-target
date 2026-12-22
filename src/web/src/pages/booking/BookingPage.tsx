import { useEffect, useState } from "react";
import {
    fetchWeek,
    halfTargetNames,
    type Day,
    type Week,
} from "@/services/weekApi";
import { dayLabel, hoursText } from "./weekText";

type WeekState =
    { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; week: Week };

// The bare page: the free hours of each day as plain text (task T3).
// Phase 3 replaces it with the design.
export function BookingPage() {
    const [state, setState] = useState<WeekState>({ kind: "loading" });

    useEffect(() => {
        const controller = new AbortController();

        fetchWeek(controller.signal)
            .then((week) => setState({ kind: "loaded", week }))
            .catch((error: unknown) => {
                // The page has gone, so nobody sees the answer.
                if (controller.signal.aborted) {
                    return;
                }
                console.error(error);
                setState({ kind: "failed" });
            });

        return () => controller.abort();
    }, []);

    // Plan section 3.3: the status is 200 even when no day loaded.
    const week =
        state.kind === "loaded" && state.week.days.some((day) => day.loaded)
            ? state.week
            : null;

    return (
        <main>
            <h1>Pick a Target</h1>
            {/* Always on the page, so a screen reader says when the text changes. */}
            <p role="status">{statusText(state, week)}</p>
            {week?.days.map((day) => (
                <DayText key={day.date} day={day} />
            ))}
        </main>
    );
}

function statusText(state: WeekState, week: Week | null): string {
    if (state.kind === "loading") {
        return "Loading this week’s bookings…";
    }
    if (week === null) {
        return "Picktime isn’t answering";
    }
    return "";
}

function DayText({ day }: { day: Day }) {
    const headingId = `day-${day.date}`;

    return (
        <section aria-labelledby={headingId}>
            <h2 id={headingId}>{dayLabel(day.date)}</h2>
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
