import { useSyncExternalStore } from "react";
import type { LondonHour } from "@/booking/hours";
import { londonHour } from "@/booking/londonTime";

const checkEveryMs = 5_000;

// The hour in London now. The page draws again when a new hour starts.
export function useLondonHour(): LondonHour {
    // Text, because React compares the old and the new value.
    const [date, hour] = useSyncExternalStore(subscribe, readClock).split(" ");
    return { date, hour: Number(hour) };
}

function readClock(): string {
    const { date, hour } = londonHour(new Date());
    return `${date} ${hour}`;
}

function subscribe(onChange: () => void): () => void {
    const timer = setInterval(onChange, checkEveryMs);
    // A browser slows the timers of a hidden page.
    document.addEventListener("visibilitychange", onChange);

    return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", onChange);
    };
}
