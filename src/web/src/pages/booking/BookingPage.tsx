import { Activity, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addHours } from "@/booking/addHours";
import type { PickedHour } from "@/booking/hours";
import { londonClock, weekFrom } from "@/booking/londonTime";
import {
    addPicks,
    isPicked,
    removePicks,
    removeRun,
    type GridHour,
} from "@/booking/picks";
import {
    clearDetails,
    emptyDetails,
    loadDetails,
} from "@/services/savedDetails";
import layout from "@/styles/layout.module.css";
import { addedText } from "./addedText";
import { AddHoursCard } from "./AddHoursCard";
import { BookBar } from "./BookBar";
import styles from "./BookingPage.module.css";
import { DayButtons } from "./DayButtons";
import { DayGrid } from "./DayGrid";
import { DayKey } from "./DayKey";
import { ReadProblem } from "./ReadProblem";
import { RetryLine } from "./RetryLine";
import { SavedDetailsNote } from "./SavedDetailsNote";
import { TopBand, type View } from "./TopBand";
import { useHourPicking } from "./useHourPicking";
import { useLondonHour } from "./useLondonHour";
import { useWeek } from "./useWeek";
import { WeekGrid } from "./WeekGrid";
import { WeekKey } from "./WeekKey";
import { dayLabel, joinWords, longDayLabel, weekLabel } from "./weekText";
import { YourDetails } from "./YourDetails";

export function BookingPage() {
    const [view, setView] = useState<View>("week");
    const [openedDate, setOpenedDate] = useState<string | null>(null);
    const [savedDetails, setSavedDetails] = useState(loadDetails);
    const [details, setDetails] = useState(savedDetails ?? emptyDetails);
    // The same picks for both views.
    const [picks, setPicks] = useState<PickedHour[]>([]);
    // What "Add hours by day and time" did.
    const [addedMessage, setAddedMessage] = useState("");
    const firstNameRef = useRef<HTMLInputElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const now = useLondonHour();
    const { week, loadedAt, hasFailed, isReading, readAgain } = useWeek();

    const picking = useHourPicking({
        isPicked: (hour) => isPicked(picks, hour),
        onPick: changePicks,
    });

    const isWeekView = view === "week";
    const isDown = week === undefined && hasFailed;
    const dates = week?.days.map((day) => day.date) ?? weekFrom(now.date);
    const missingDays = week?.days.filter((day) => !day.loaded) ?? [];
    // Today, until the archer opens another day. Also when that day is over.
    const shownDate = dates.find((date) => date === openedDate) ?? dates[0];

    function changePicks(hours: GridHour[], pick: boolean) {
        if (week === undefined) {
            return;
        }

        const newPicks = pick
            ? addPicks(picks, hours, {
                  week,
                  now,
                  yourTarget: details.target,
              })
            : removePicks(picks, hours);
        // At once, so that the next step of a fast drag starts from these picks.
        flushSync(() => setPicks(newPicks));
    }

    function addHoursByTime(dates: string[], from: number, to: number) {
        if (week === undefined) {
            return;
        }

        const addedDays = addHours({
            days: week.days,
            dates,
            from,
            to,
            now,
            picks,
            yourTarget: details.target,
        });
        setPicks([...picks, ...addedDays.flatMap((day) => day.added)]);
        setAddedMessage(addedText(addedDays, details.target));
    }

    function clearPicks() {
        setPicks([]);
        setAddedMessage("");
    }

    function openDay(date: string) {
        // At once, so that a screen reader reads the new day when the focus moves.
        flushSync(() => {
            setOpenedDate(date);
            setView("day");
        });
        // The pressed button has gone, so the keyboard needs a new place.
        headingRef.current?.focus();
        // The archer may be far down the week. The way back is at the top.
        window.scrollTo(0, 0);
    }

    function tryAgain() {
        readAgain();
        // The button goes away when the read works, so the keyboard needs a new place.
        headingRef.current?.focus();
    }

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
                    {!isWeekView && (
                        <div className={styles.days}>
                            <DayButtons
                                dates={dates}
                                pressedDates={[shownDate]}
                                onPress={setOpenedDate}
                            />
                        </div>
                    )}
                    {/* Keeps the days and times while the archer looks at one day. */}
                    <Activity
                        mode={isWeekView && !isDown ? "visible" : "hidden"}
                    >
                        <AddHoursCard
                            dates={dates}
                            canAdd={week !== undefined}
                            message={addedMessage}
                            onAdd={addHoursByTime}
                        />
                    </Activity>
                    <section className={styles.card}>
                        <div
                            className={
                                isWeekView
                                    ? `${styles.top} ${styles.stacked}`
                                    : styles.top
                            }
                        >
                            <h2 ref={headingRef} tabIndex={-1}>
                                {isWeekView
                                    ? weekLabel(dates)
                                    : longDayLabel(shownDate)}
                            </h2>
                            {!isDown && (isWeekView ? <WeekKey /> : <DayKey />)}
                        </div>
                        {week !== undefined && hasFailed && (
                            <RetryLine
                                text={`Couldn’t get the latest bookings. These are from ${londonClock(loadedAt)}.`}
                                onRetry={tryAgain}
                            />
                        )}
                        {isWeekView && missingDays.length > 0 && (
                            <RetryLine
                                text={`${joinWords(missingDays.map((day) => dayLabel(day.date)))} didn’t load, so you can’t pick those hours yet.`}
                                onRetry={tryAgain}
                            />
                        )}
                        {isDown && (
                            <ReadProblem
                                title="Picktime isn’t answering"
                                text="This page can’t show what’s free or book anything without it. Try again in a minute."
                                onRetry={tryAgain}
                            />
                        )}
                        {isWeekView && !isDown && (
                            <WeekGrid
                                dates={dates}
                                week={week}
                                now={now}
                                picks={picks}
                                picking={picking}
                                onOpenDay={openDay}
                            />
                        )}
                        {!isWeekView && !isDown && (
                            <DayGrid
                                date={shownDate}
                                day={week?.days.find(
                                    (day) => day.date === shownDate,
                                )}
                                now={now}
                                picks={picks}
                                picking={picking}
                                onRetry={tryAgain}
                            />
                        )}
                    </section>
                    {savedDetails !== null && (
                        <SavedDetailsNote onForget={forgetDetails} />
                    )}
                </div>
            </main>
            <BookBar
                message={barMessage(isReading, isDown)}
                picks={picks}
                onRemove={(run) => setPicks(removeRun(picks, run))}
                onClear={clearPicks}
            />
        </>
    );
}

function barMessage(isReading: boolean, isDown: boolean): string {
    if (isReading) {
        return "Loading this week’s bookings…";
    }
    return isDown
        ? "Booking isn’t possible right now."
        : "Pick the hours you want.";
}
