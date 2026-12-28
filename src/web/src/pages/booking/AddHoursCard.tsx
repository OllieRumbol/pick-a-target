import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { allHours } from "@/booking/hours";
import buttons from "@/styles/buttons.module.css";
import styles from "./AddHoursCard.module.css";
import { DayButtons } from "./DayButtons";
import { hourLabel } from "./weekText";

type AddHoursCardProps = {
    dates: string[];
    canAdd: boolean;
    // What the last add did. Empty before the first one.
    message: string;
    // `to` is the end, so 17 to 20 is 3 hours.
    onAdd: (dates: string[], from: number, to: number) => void;
};

// "Add hours by day and time", over the grid in week view (design section 6).
export function AddHoursCard({
    dates,
    canAdd,
    message,
    onAdd,
}: AddHoursCardProps) {
    const [pressedDates, setPressedDates] = useState<string[]>([]);
    const [from, setFrom] = useState(17);
    const [to, setTo] = useState(20);
    const messageRef = useRef<HTMLParagraphElement>(null);
    const titleId = useId();

    // A day that is over leaves the week.
    const chosenDates = dates.filter((date) => pressedDates.includes(date));

    function pressDay(date: string) {
        setPressedDates(
            chosenDates.includes(date)
                ? chosenDates.filter((chosen) => chosen !== date)
                : [...chosenDates, date],
        );
    }

    function changeFrom(hour: number) {
        setFrom(hour);
        setTo(Math.max(to, hour + 1));
    }

    function changeTo(hour: number) {
        setTo(hour);
        setFrom(Math.min(from, hour - 1));
    }

    function add() {
        // At once, so that the whole message is there to look for.
        flushSync(() => {
            onAdd(chosenDates, from, to);
            setPressedDates([]);
        });
        // The button is off now, so the keyboard needs a new place.
        const text = messageRef.current;
        text?.focus({ preventScroll: isInView(text) });
    }

    return (
        <section className={styles.card} aria-labelledby={titleId}>
            <h2 id={titleId}>Add hours by day and time</h2>
            <DayButtons
                dates={dates}
                pressedDates={chosenDates}
                onPress={pressDay}
            />
            <div className={styles.row}>
                <TimeField
                    label="From"
                    hours={allHours}
                    value={from}
                    onChange={changeFrom}
                />
                <TimeField
                    label="to"
                    hours={allHours.map((hour) => hour + 1)}
                    value={to}
                    onChange={changeTo}
                />
                <button
                    className={buttons.outline}
                    type="button"
                    disabled={!canAdd || chosenDates.length === 0}
                    onClick={add}
                >
                    Add these hours
                </button>
            </div>
            {/* Always on the page, so a screen reader says when the text changes. */}
            <p
                ref={messageRef}
                className={styles.message}
                role="status"
                tabIndex={-1}
            >
                {message}
            </p>
        </section>
    );
}

// False when the Book bar covers the end of the text.
function isInView(text: HTMLElement): boolean {
    const { left, bottom } = text.getBoundingClientRect();
    return document.elementFromPoint(left, bottom - 1) === text;
}

type TimeFieldProps = {
    label: string;
    hours: number[];
    value: number;
    onChange: (hour: number) => void;
};

function TimeField({ label, hours, value, onChange }: TimeFieldProps) {
    const id = useId();

    return (
        <div className={styles.field}>
            <label htmlFor={id}>{label}</label>
            <select
                id={id}
                value={value}
                onChange={(event) => onChange(Number(event.target.value))}
            >
                {hours.map((hour) => (
                    <option key={hour} value={hour}>
                        {hourLabel(hour)}
                    </option>
                ))}
            </select>
        </div>
    );
}
