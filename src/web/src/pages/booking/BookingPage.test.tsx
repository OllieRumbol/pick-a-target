import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import { saveDetails } from "@/services/savedDetails";
import type { Day } from "@/services/weekApi";
import { BookingPage } from "./BookingPage";

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
beforeEach(() => localStorage.clear());
afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
});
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
        expect(
            screen.getByRole("heading", { name: "22 to 29 December" }),
        ).toBeInTheDocument();
        expect(
            within(screen.getByRole("main")).getAllByRole("region"),
        ).toHaveLength(8);
        expect(screen.getByRole("status")).toHaveTextContent(
            "Pick the hours you want.",
        );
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
            "Booking isn’t possible right now.",
        );
        expect(
            within(screen.getByRole("main")).queryByRole("region"),
        ).not.toBeInTheDocument();
    });

    it("says Picktime is not answering when the API fails", async () => {
        answerWeek({ title: "Something went wrong in Pick a Target." }, 500);

        render(<BookingPage />);

        expect(
            await screen.findByText("Picktime isn’t answering"),
        ).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent(
            "Booking isn’t possible right now.",
        );
    });

    it("says Picktime is not answering when the API cannot be reached", async () => {
        server.use(http.get("/api/week", () => HttpResponse.error()));

        render(<BookingPage />);

        expect(
            await screen.findByText("Picktime isn’t answering"),
        ).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent(
            "Booking isn’t possible right now.",
        );
    });

    it("shows the week first, and one day after the archer presses Day", async () => {
        const user = userEvent.setup();
        answerWeek(week());
        render(<BookingPage />);
        const dayButton = screen.getByRole("button", { name: "Day" });
        const weekButton = screen.getByRole("button", { name: "Week" });
        await screen.findByRole("heading", { name: "22 to 29 December" });
        expect(weekButton).toHaveAttribute("aria-pressed", "true");
        expect(dayButton).toHaveAttribute("aria-pressed", "false");

        await user.click(dayButton);

        expect(
            screen.getByRole("heading", { name: "Tuesday 22 December" }),
        ).toBeInTheDocument();
        expect(
            within(screen.getByRole("main")).getAllByRole("region"),
        ).toHaveLength(1);
        expect(dayButton).toHaveAttribute("aria-pressed", "true");
        expect(weekButton).toHaveAttribute("aria-pressed", "false");
    });

    it("has a Book button that does nothing while nothing is picked", async () => {
        answerWeek(week());

        render(<BookingPage />);
        await screen.findByText("Pick the hours you want.");

        expect(screen.getByRole("button", { name: "Book" })).toBeDisabled();
    });
});

describe("the archer's details", () => {
    const robin = {
        firstName: "Robin",
        lastName: "Sample",
        email: "robin@example.com",
        target: "2b",
    } as const;

    function expectEmptyDetails() {
        expect(screen.getByLabelText("First name")).toHaveValue("");
        expect(screen.getByLabelText("Last name")).toHaveValue("");
        expect(screen.getByLabelText("Email")).toHaveValue("");
        expect(screen.getByLabelText("Your target")).toHaveValue("Any");
        expect(
            screen.queryByRole("button", { name: "Forget me" }),
        ).not.toBeInTheDocument();
    }

    beforeEach(() => answerWeek(week()));

    it("are empty on a first visit, with nothing to forget", async () => {
        render(<BookingPage />);
        await screen.findByText("Pick the hours you want.");

        expectEmptyDetails();
    });

    it("fill in when they are saved, and Forget me clears them", async () => {
        const user = userEvent.setup();
        saveDetails(robin);
        render(<BookingPage />);
        await screen.findByText("Pick the hours you want.");
        expect(screen.getByLabelText("First name")).toHaveValue("Robin");
        expect(screen.getByLabelText("Last name")).toHaveValue("Sample");
        expect(screen.getByLabelText("Email")).toHaveValue("robin@example.com");
        expect(screen.getByLabelText("Your target")).toHaveValue("2b");
        expect(
            screen.getByText("Your details are saved on this device only."),
        ).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Forget me" }));

        expectEmptyDetails();
        expect(localStorage).toHaveLength(0);
        expect(screen.getByLabelText("First name")).toHaveFocus();
    });

    it("are not saved while the archer types", async () => {
        const user = userEvent.setup();
        render(<BookingPage />);
        await screen.findByText("Pick the hours you want.");

        await user.type(screen.getByLabelText("First name"), "Robin");

        expect(localStorage).toHaveLength(0);
    });

    it("start empty when the browser refuses to save", async () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("Access is denied.", "SecurityError");
        });

        render(<BookingPage />);
        await screen.findByText("Pick the hours you want.");

        expectEmptyDetails();
    });
});
