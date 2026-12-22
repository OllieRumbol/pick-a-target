import { render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Day } from "@/services/weekApi";
import { BookingPage } from "./BookingPage";

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const allFree = {
    "1a": [],
    "1b": [],
    "2a": [],
    "2b": [],
    "3a": [],
    "3b": [],
    "4a": [],
    "4b": [],
};

// The 8 days from Tuesday 22 December 2026, each loaded with no free hour.
function week(changes: Record<string, Day> = {}): { days: Day[] } {
    const dates = ["22", "23", "24", "25", "26", "27", "28", "29"].map(
        (day) => `2026-12-${day}`,
    );
    return {
        days: dates.map(
            (date) => changes[date] ?? { date, loaded: true, free: allFree },
        ),
    };
}

function answerWeek(body: Record<string, unknown>, status = 200) {
    server.use(
        http.get("/api/week", () => HttpResponse.json(body, { status })),
    );
}

describe("BookingPage", () => {
    it("says it is loading, then lists the free hours of each day", async () => {
        answerWeek(
            week({
                "2026-12-22": {
                    date: "2026-12-22",
                    loaded: true,
                    free: { ...allFree, "1a": [7, 8, 17], "4b": [22] },
                },
            }),
        );

        render(<BookingPage />);

        expect(screen.getByRole("status")).toHaveTextContent(
            "Loading this week’s bookings…",
        );
        const tuesday = await screen.findByRole("region", { name: "Tue 22" });
        expect(
            within(tuesday).getByText("1a: 07:00, 08:00, 17:00"),
        ).toBeInTheDocument();
        expect(
            within(tuesday).getByText("1b: no free hours"),
        ).toBeInTheDocument();
        expect(within(tuesday).getByText("4b: 22:00")).toBeInTheDocument();
        expect(screen.getAllByRole("region")).toHaveLength(8);
        expect(screen.getByRole("status")).toBeEmptyDOMElement();
        expect(
            screen.queryByText("Loading this week’s bookings…"),
        ).not.toBeInTheDocument();
    });

    it("says which day did not load, and lists the other days", async () => {
        answerWeek(
            week({
                "2026-12-23": { date: "2026-12-23", loaded: false, free: null },
            }),
        );

        render(<BookingPage />);

        const wednesday = await screen.findByRole("region", { name: "Wed 23" });
        expect(
            within(wednesday).getByText("Wed 23 didn’t load"),
        ).toBeInTheDocument();
        expect(
            within(wednesday).queryByRole("listitem"),
        ).not.toBeInTheDocument();
        const tuesday = screen.getByRole("region", { name: "Tue 22" });
        expect(within(tuesday).getAllByRole("listitem")).toHaveLength(8);
    });

    it("says Picktime is not answering when no day loaded", async () => {
        const notLoaded = week();
        notLoaded.days = notLoaded.days.map((day) => ({
            date: day.date,
            loaded: false,
            free: null,
        }));
        answerWeek(notLoaded);

        render(<BookingPage />);

        expect(
            await screen.findByText("Picktime isn’t answering"),
        ).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent(
            "Picktime isn’t answering",
        );
        expect(screen.queryByRole("region")).not.toBeInTheDocument();
    });

    it("says Picktime is not answering when the API fails", async () => {
        answerWeek({ title: "Something went wrong in Pick a Target." }, 500);

        render(<BookingPage />);

        expect(
            await screen.findByText("Picktime isn’t answering"),
        ).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent(
            "Picktime isn’t answering",
        );
    });

    it("says Picktime is not answering when the API cannot be reached", async () => {
        server.use(http.get("/api/week", () => HttpResponse.error()));

        render(<BookingPage />);

        expect(
            await screen.findByText("Picktime isn’t answering"),
        ).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent(
            "Picktime isn’t answering",
        );
    });
});
