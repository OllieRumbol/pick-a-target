import { useEffect, useRef, useState } from "react";
import {
    clearDetails,
    emptyDetails,
    loadDetails,
} from "@/services/savedDetails";
import { fetchWeek, type Week } from "@/services/weekApi";
import layout from "@/styles/layout.module.css";
import { BookBar } from "./BookBar";
import styles from "./BookingPage.module.css";
import { SavedDetailsNote } from "./SavedDetailsNote";
import { TopBand, type View } from "./TopBand";
import { FreeHoursList } from "./FreeHoursList";
import { longDayLabel, weekLabel } from "./weekText";
import { YourDetails } from "./YourDetails";

type WeekState =
    { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; week: Week };

export function BookingPage() {
    const [view, setView] = useState<View>("week");
    const [savedDetails, setSavedDetails] = useState(loadDetails);
    const [details, setDetails] = useState(savedDetails ?? emptyDetails);
    const [weekState, setWeekState] = useState<WeekState>({ kind: "loading" });
    const firstNameRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const controller = new AbortController();

        fetchWeek(controller.signal)
            .then((week) =>
                // Plan section 3.3: the status is 200 even when no day loaded.
                setWeekState(
                    week.days.some((day) => day.loaded)
                        ? { kind: "loaded", week }
                        : { kind: "failed" },
                ),
            )
            .catch((error: unknown) => {
                // The page has gone, so nobody sees the answer.
                if (controller.signal.aborted) {
                    return;
                }
                console.error(error);
                setWeekState({ kind: "failed" });
            });

        return () => controller.abort();
    }, []);

    function forgetDetails() {
        clearDetails();
        setSavedDetails(null);
        setDetails(emptyDetails);
        // The button goes away, so the keyboard needs a new place.
        firstNameRef.current?.focus();
    }

    return (
        <>
            <TopBand view={view} onViewChange={setView} />
            <YourDetails
                details={details}
                onChange={setDetails}
                firstNameRef={firstNameRef}
            />
            <main className={styles.main}>
                <div className={layout.wrap}>
                    {weekState.kind === "loaded" && (
                        <LoadedCard week={weekState.week} view={view} />
                    )}
                    {weekState.kind === "failed" && (
                        <section className={styles.card}>
                            <h2 className={styles.heading}>
                                Picktime isn’t answering
                            </h2>
                        </section>
                    )}
                    {savedDetails !== null && (
                        <SavedDetailsNote onForget={forgetDetails} />
                    )}
                </div>
            </main>
            <BookBar message={barMessages[weekState.kind]} />
        </>
    );
}

const barMessages: Record<WeekState["kind"], string> = {
    loading: "Loading this week’s bookings…",
    failed: "Booking isn’t possible right now.",
    loaded: "Pick the hours you want.",
};

function LoadedCard({ week, view }: { week: Week; view: View }) {
    // Until T12 adds the day buttons, day view shows today.
    const days = view === "week" ? week.days : week.days.slice(0, 1);
    const heading =
        view === "week"
            ? weekLabel(days.map((day) => day.date))
            : longDayLabel(days[0].date);

    return (
        <section className={styles.card}>
            <h2 className={styles.heading}>{heading}</h2>
            <FreeHoursList days={days} />
        </section>
    );
}
