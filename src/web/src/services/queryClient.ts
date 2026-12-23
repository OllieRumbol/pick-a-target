import { QueryCache, QueryClient } from "@tanstack/react-query";

export function createQueryClient(): QueryClient {
    return new QueryClient({
        queryCache: new QueryCache({
            // The page shows its own words for a failed read. This keeps the cause.
            onError: (error) => console.error(error),
        }),
    });
}
