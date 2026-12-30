import { useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { withBooked, type PickedHour } from "@/booking/hours";
import { fetchWeek, type Week } from "@/services/weekApi";

const queryKey = ["week"];

// Reads the week, and reads it again when the archer comes back to the page after more than
// a minute (plan section 3.5).
export function useWeek() {
    const queryClient = useQueryClient();
    // The days with new bookings, until a read of them has worked.
    const freshDates = useRef<string[]>([]);

    async function readWeek(signal: AbortSignal) {
        const dates = freshDates.current;
        const week = await fetchWeek(signal, dates);
        if (freshDates.current === dates) {
            freshDates.current = [];
        }
        return week;
    }

    const { data, dataUpdatedAt, isError, isFetching, refetch } = useQuery({
        queryKey,
        queryFn: ({ signal }) => readWeek(signal),
        staleTime: 60_000,
        // The API has already tried again.
        retry: false,
        // Without a connection, a read fails at once and the page says so. By default it would
        // wait and say nothing. It reads again when the connection is back.
        networkMode: "always",
        refetchOnReconnect: true,
    });

    return {
        // The last week that loaded. It stays when a later read fails.
        week: data,
        loadedAt: dataUpdatedAt,
        hasFailed: isError,
        isReading: isFetching,
        // A second press waits for the read that is running.
        readAgain: () => void refetch({ cancelRefetch: false }),
        // Shows the hours as booked at once, and then reads their days again.
        readAfterBooking: (dates: string[], bookedHours: PickedHour[]) => {
            queryClient.setQueryData<Week>(
                queryKey,
                (week) => week && withBooked(week, bookedHours),
                // The other hours are still from the last read.
                { updatedAt: dataUpdatedAt },
            );
            // With the days of an earlier booking, when no read of them has worked yet.
            freshDates.current = [
                ...new Set([...freshDates.current, ...dates]),
            ];
            // Stops a read that is running, because it can have the old bookings.
            void refetch({ cancelRefetch: true });
        },
    };
}
