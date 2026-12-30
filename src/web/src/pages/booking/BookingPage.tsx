import { Activity, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addHours } from "@/booking/addHours";
import { checkPicks } from "@/booking/gonePicks";
import type { PickedHour } from "@/booking/hours";
import { londonClock, weekFrom } from "@/booking/londonTime";
import { findMissingDetails, trimDetails } from "@/booking/missingDetails";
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
    saveDetails,
    type Details,
} from "@/services/savedDetails";
import layout from "@/styles/layout.module.css";
import { addedText } from "./addedText";
import { AddHoursCard } from "./AddHoursCard";
import { BookBar } from "./BookBar";
import { BookingDialog } from "./BookingDialog";
import styles from "./BookingPage.module.css";
import { goneText, missingText } from "./bookingText";
import { DayButtons } from "./DayButtons";
import { DayGrid } from "./DayGrid";
import { DayKey } from "./DayKey";
import { ReadProblem } from "./ReadProblem";
import { RetryLine } from "./RetryLine";
import { SavedDetailsNote } from "./SavedDetailsNote";
import { TopBand, type View } from "./TopBand";
import { useBooking } from "./useBooking";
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
    // Which picks have gone since the last read.
    const [goneMessage, setGoneMessage] = useState("");
    // From a press on Book without the details, until they are complete.
    const [needsDetails, setNeedsDetails] = useState(false);
    const formId = useId();
    const firstNameRef = useRef<HTMLInputElement>(null);
    const lastNameRef = useRef<HTMLInputElement>(null);
    const emailRef = useRef<HTMLInputElement>(null);
    const barMessageRef = useRef<HTMLParagraphElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const now = useLondonHour();
    const {
        week,
        loadedAt,
        hasFailed,
        isReading,
        readAgain,
        readAfterBooking,
    } = useWeek();
    const { booking, book, closeBooking } = useBooking();
    const [checkedAt, setCheckedAt] = useState(loadedAt);

    // Compares the picks with each new read, before the page shows it. Not during a booking,
    // because the archer's own new bookings are not gone picks.
    if (week !== undefined && booking === null && loadedAt !== checkedAt) {
        setCheckedAt(loadedAt);
        const checked = checkPicks(picks, week, now);
        if (checked.kept.length < picks.length) {
            setPicks(checked.kept);
            setGoneMessage(goneText(checked));
        }
    }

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
    // Nothing to put right while there is nothing to book.
    const missing =
        needsDetails && picks.length > 0 ? findMissingDetails(details) : [];

    function choosePicks(newPicks: PickedHour[]) {
        setPicks(newPicks);
        setGoneMessage("");
    }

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
        flushSync(() => choosePicks(newPicks));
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
        choosePicks([...picks, ...addedDays.flatMap((day) => day.added)]);
        setAddedMessage(addedText(addedDays, details.target));
    }

    function clearPicks() {
        choosePicks([]);
        setAddedMessage("");
        setNeedsDetails(false);
    }

    function changeDetails(newDetails: Details) {
        setDetails(newDetails);
        if (findMissingDetails(newDetails).length === 0) {
            setNeedsDetails(false);
        }
    }

    function bookPicks() {
        setGoneMessage("");

        const [firstMissing] = findMissingDetails(details);
        if (firstMissing !== undefined) {
            setNeedsDetails(true);
            const fields = {
                firstName: firstNameRef,
                lastName: lastNameRef,
                email: emailRef,
            };
            fields[firstMissing].current?.focus();
            return;
        }

        const archer = trimDetails(details);
        if (saveDetails(archer)) {
            setSavedDetails(archer);
        }
        void book(picks, archer);
    }

    function finishBooking() {
        if (booking === null) {
            return;
        }

        const dates = booking.hours.map(({ pick }) => pick.date);
        // Taken by someone else is booked too.
        const bookedHours = booking.hours
            .filter(({ status }) => status === "booked" || status === "taken")
            .map(({ pick }) => pick);
        closeBooking();
        clearPicks();
        readAfterBooking([...new Set(dates)], bookedHours);
        // The Book button is off now, so the keyboard needs a new place.
        barMessageRef.current?.focus();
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
        setNeedsDetails(false);
        // The button goes away, so the keyboard needs a new place.
        firstNameRef.current?.focus();
    }

    return (
        <>
            <TopBand view={view} onViewChange={setView} />
            <YourDetails
                details={details}
                onChange={changeDetails}
                missing={missing}
                fieldRefs={{
                    firstName: firstNameRef,
                    lastName: lastNameRef,
                    email: emailRef,
                }}
                formId={formId}
                onSubmit={bookPicks}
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
                                text={`Couldn’t get the latest bookings. These are from ${londonClock(new Date(loadedAt))}.`}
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
                problem={missing.length > 0 ? missingText(missing) : ""}
                goneMessage={goneMessage}
                messageRef={barMessageRef}
                picks={picks}
                formId={formId}
                onRemove={(run) => choosePicks(removeRun(picks, run))}
                onClear={clearPicks}
            />
            {booking !== null && (
                <BookingDialog booking={booking} onDone={finishBooking} />
            )}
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
