import { useRef, useState } from "react";
import { inTimeOrder, type PickedHour } from "@/booking/hours";
import {
    bookHour,
    type Archer,
    type BookingResult,
} from "@/services/bookingApi";

export type HourStatus = "waiting" | "sending" | BookingResult;
export type BookingHour = { pick: PickedHour; status: HourStatus };
export type Booking = { archer: Archer; hours: BookingHour[] };

// Books the picked hours one at a time (spec section 6.4). The booking is null when there is
// none to show.
export function useBooking() {
    const [booking, setBooking] = useState<Booking | null>(null);
    // A second press can come before the page has drawn the first one.
    const isRunning = useRef(false);

    function setStatus(index: number, status: HourStatus) {
        setBooking(
            (booking) =>
                booking && {
                    ...booking,
                    hours: booking.hours.map((hour, i) =>
                        i === index ? { ...hour, status } : hour,
                    ),
                },
        );
    }

    async function book(picks: PickedHour[], archer: Archer) {
        if (isRunning.current) {
            return;
        }
        isRunning.current = true;

        const picksToBook = inTimeOrder(picks);
        setBooking({
            archer,
            hours: picksToBook.map((pick) => ({ pick, status: "waiting" })),
        });

        for (const [index, pick] of picksToBook.entries()) {
            setStatus(index, "sending");
            setStatus(index, await bookHour(pick, archer));
        }

        isRunning.current = false;
    }

    return { booking, book, closeBooking: () => setBooking(null) };
}
