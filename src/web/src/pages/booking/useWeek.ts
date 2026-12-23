import { useQuery } from "@tanstack/react-query";
import { fetchWeek } from "@/services/weekApi";

// Reads the week, and reads it again when the archer comes back to the page after more than
// a minute (plan section 3.5).
export function useWeek() {
    const { data, dataUpdatedAt, isError, isFetching, refetch } = useQuery({
        queryKey: ["week"],
        queryFn: ({ signal }) => fetchWeek(signal),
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
        loadedAt: new Date(dataUpdatedAt),
        hasFailed: isError,
        isReading: isFetching,
        // A second press waits for the read that is running.
        readAgain: () => void refetch({ cancelRefetch: false }),
    };
}
