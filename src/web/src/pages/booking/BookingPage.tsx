import { useEffect, useState } from "react";
import { fetchWeek, halfTargetNames, type Week } from "@/services/weekApi";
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

    return (
        <main>
            <h1>Pick a Target</h1>
            <WeekText state={state} />
        </main>
    );
}

function WeekText({ state }: { state: WeekState }) {
    if (state.kind === "loading") {
        return <p>Loading this week’s bookings…</p>;
    }

    // Plan section 3.3: the status is 200 even when no day loaded.
    const noDayLoaded =
        state.kind === "failed" || state.week.days.every((day) => !day.loaded);
    if (noDayLoaded) {
        return <p>Picktime isn’t answering</p>;
    }

    return state.week.days.map((day) => (
        <section key={day.date} aria-label={dayLabel(day.date)}>
            <h2>{dayLabel(day.date)}</h2>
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
    ));
}
