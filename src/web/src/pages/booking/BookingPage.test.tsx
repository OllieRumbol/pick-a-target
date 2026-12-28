import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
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
import { createQueryClient } from "@/services/queryClient";
import { saveDetails } from "@/services/savedDetails";
import type { Day } from "@/services/weekApi";
import { exampleWeek } from "@/test/exampleWeek";
import { BookingPage } from "./BookingPage";

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
beforeEach(() => {
    localStorage.clear();
    // The time in the design's pictures. Only the date is false, so waiting still works.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T19:30Z") });
});
afterEach(() => {
    server.resetHandlers();
    vi.useRealTimers();
    vi.restoreAllMocks();
});
afterAll(() => server.close());

function renderPage() {
    render(
        <QueryClientProvider client={createQueryClient()}>
            <BookingPage />
        </QueryClientProvider>,
    );
}

// Both of these count the reads.
function answerWeek(days: Day[] = exampleWeek) {
    const reads = { count: 0 };
    server.use(
        http.get("/api/week", () => {
            reads.count++;
            return HttpResponse.json({ days });
        }),
    );
    return reads;
}

// The page writes the cause of the failure to the console.
function failWeek() {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reads = { count: 0 };
    server.use(
        http.get("/api/week", () => {
            reads.count++;
            return HttpResponse.json(
                { title: "Something went wrong in Pick a Target." },
                { status: 500 },
            );
        }),
    );
    return reads;
}

function without(...dates: string[]): Day[] {
    return exampleWeek.map((day) =>
        dates.includes(day.date)
            ? { date: day.date, loaded: false, free: null }
            : day,
    );
}

const weekIsShown = () => screen.findByText("Pick the hours you want.");

const hourCell = (name: string) => screen.getByRole("button", { name });

function comeBack() {
    act(() => {
        document.dispatchEvent(
            new Event("visibilitychange", { bubbles: true }),
        );
    });
}

describe("week view", () => {
    it("shows the days and the hours while it loads", async () => {
        answerWeek();

        renderPage();

        expect(screen.getByRole("status")).toHaveTextContent(
            "Loading this week’s bookings…",
        );
        expect(
            screen.getByRole("heading", { name: "20 to 27 December" }),
        ).toBeInTheDocument();
        expect(hourCell("Tuesday 22 December, 17:00, loading")).toBeDisabled();
        expect(
            screen.getAllByRole("button", { name: /loading$/ }),
        ).toHaveLength(
            // 8 days of 16 hours, less the 13 hours that have passed today.
            8 * 16 - 13,
        );
        expect(screen.getByLabelText("First name")).toBeEnabled();

        await weekIsShown();
        expect(
            screen.queryByRole("button", { name: /loading$/ }),
        ).not.toBeInTheDocument();
    });

    it("says what is free, full and past in each hour", async () => {
        answerWeek();
        renderPage();
        await weekIsShown();

        const free = hourCell(
            "Tuesday 22 December, 18:00, free targets 2a, 3a, 4a, 4b",
        );
        expect(free).toBeEnabled();
        expect(free).toHaveAttribute("title", "Free: 2a, 3a, 4a, 4b");

        const full = hourCell("Thursday 24 December, 18:00, full");
        expect(full).toBeDisabled();
        expect(full).toHaveTextContent("Full");

        const past = hourCell("Sunday 20 December, 19:00, past");
        expect(past).toBeDisabled();
        expect(past).toHaveTextContent("");
        expect(
            hourCell(
                "Sunday 20 December, 20:00, free targets 1a, 1b, 2a, 2b, 3a, 3b, 4a, 4b",
            ),
        ).toBeEnabled();
    });

    it("shows an hour as past from the minute it starts", async () => {
        vi.useRealTimers();
        vi.useFakeTimers({
            toFake: ["Date", "setInterval", "clearInterval"],
            now: new Date("2026-12-20T19:59:59Z"),
        });
        answerWeek();
        renderPage();
        await weekIsShown();
        const isFree = /^Sunday 20 December, 20:00, free targets/;
        expect(screen.getByRole("button", { name: isFree })).toBeEnabled();

        act(() => {
            vi.advanceTimersByTime(5_000);
        });

        expect(hourCell("Sunday 20 December, 20:00, past")).toBeDisabled();
        expect(
            screen.queryByRole("button", { name: isFree }),
        ).not.toBeInTheDocument();
    });

    it("explains the bars and the colours", async () => {
        answerWeek();
        renderPage();
        await weekIsShown();

        for (const words of [
            "Each pair of bars is one target.",
            "Left bar a, right bar b.",
            "Free",
            "Booked, like 3a here",
            "Your pick",
        ]) {
            expect(screen.getByText(words)).toBeInTheDocument();
        }
    });

    it("opens a day when its heading is pressed", async () => {
        const user = userEvent.setup();
        answerWeek();
        renderPage();
        await weekIsShown();

        await user.click(screen.getByRole("button", { name: "Open Tue 22" }));

        expect(
            screen.getByRole("heading", { name: "Tuesday 22 December" }),
        ).toHaveFocus();
        expect(screen.getByRole("button", { name: "Day" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
    });
});

describe("a day that did not load", () => {
    it("shows a line and question marks, and the other days work", async () => {
        answerWeek(without("2026-12-23"));

        renderPage();
        await weekIsShown();

        expect(screen.getByRole("alert")).toHaveTextContent(
            "Wed 23 didn’t load, so you can’t pick those hours yet.",
        );
        const hours = screen.getAllByRole("button", { name: /not loaded$/ });
        expect(hours).toHaveLength(16);
        for (const hour of hours) {
            expect(hour).toBeDisabled();
            expect(hour).toHaveTextContent("?");
        }
        expect(
            screen.getByRole("button", { name: /^Thursday 24 .* 17:00, free/ }),
        ).toBeEnabled();
    });

    it("names each day when several did not load", async () => {
        answerWeek(without("2026-12-23", "2026-12-24", "2026-12-25"));

        renderPage();

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Wed 23, Thu 24 and Fri 25 didn’t load, so you can’t pick those hours yet.",
        );
    });

    it("loads when the archer presses Try again", async () => {
        const user = userEvent.setup();
        answerWeek(without("2026-12-23"));
        renderPage();
        await weekIsShown();
        answerWeek();

        await user.click(screen.getByRole("button", { name: "Try again" }));

        await screen.findByRole("button", {
            name: /^Wednesday 23 December, 17:00, free/,
        });
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        // The button has gone, so the keyboard goes to the heading.
        expect(
            screen.getByRole("heading", { name: "20 to 27 December" }),
        ).toHaveFocus();
    });
});

describe("when Picktime is not answering", () => {
    async function expectPicktimeDown() {
        const alert = await screen.findByRole("alert");
        expect(
            within(alert).getByRole("heading", {
                name: "Picktime isn’t answering",
            }),
        ).toBeInTheDocument();
        expect(alert).toHaveTextContent(
            "This page can’t show what’s free or book anything without it. Try again in a minute.",
        );
        const link = within(alert).getByRole("link", { name: "Open Picktime" });
        expect(link).toHaveAttribute("href", "https://www.picktime.com/thwac");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener");
        expect(screen.getByRole("status")).toHaveTextContent(
            "Booking isn’t possible right now.",
        );
        expect(screen.getByRole("button", { name: "Book" })).toBeDisabled();
        // No grid and no key.
        expect(screen.queryByText("07:00")).not.toBeInTheDocument();
        expect(screen.queryByText("Your pick")).not.toBeInTheDocument();
    }

    it("says so when the API fails, and asks only once", async () => {
        const reads = failWeek();

        renderPage();

        await expectPicktimeDown();
        expect(reads.count).toBe(1);
    });

    it("says so when no day loaded", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        answerWeek(without(...exampleWeek.map((day) => day.date)));

        renderPage();

        await expectPicktimeDown();
    });

    it("says so when the API cannot be reached", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        server.use(http.get("/api/week", () => HttpResponse.error()));

        renderPage();

        await expectPicktimeDown();
    });

    it("shows the week when Try again works", async () => {
        const user = userEvent.setup();
        failWeek();
        renderPage();
        await expectPicktimeDown();
        answerWeek();

        await user.click(screen.getByRole("button", { name: "Try again" }));

        await weekIsShown();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(
            hourCell("Thursday 24 December, 18:00, full"),
        ).toBeInTheDocument();
    });
});

describe("coming back to the page", () => {
    const later = (time: string) => vi.setSystemTime(new Date(time));

    it("reads again after more than a minute, and not before", async () => {
        answerWeek();
        renderPage();
        await weekIsShown();
        const reads = answerWeek(without("2026-12-23"));

        later("2026-12-20T19:30:59Z");
        comeBack();
        // Long enough for a read to start.
        await new Promise((done) => setTimeout(done, 100));
        expect(reads.count).toBe(0);

        later("2026-12-20T19:31:01Z");
        comeBack();
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Wed 23 didn’t load",
        );
        expect(reads.count).toBe(1);
    });

    it("says so when there is no connection, and reads again when it is back", async () => {
        answerWeek();
        renderPage();
        await weekIsShown();
        vi.spyOn(console, "error").mockImplementation(() => {});
        server.use(http.get("/api/week", () => HttpResponse.error()));
        act(() => void window.dispatchEvent(new Event("offline")));

        later("2026-12-20T19:45:00Z");
        comeBack();
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Couldn’t get the latest bookings.",
        );

        answerWeek();
        act(() => void window.dispatchEvent(new Event("online")));
        await waitFor(() =>
            expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
        );
    });

    it("keeps the old week when the read fails, and asks only once", async () => {
        answerWeek();
        renderPage();
        await weekIsShown();
        const reads = failWeek();

        later("2026-12-20T19:45:00Z");
        comeBack();

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Couldn’t get the latest bookings. These are from 19:30.",
        );
        expect(reads.count).toBe(1);
        expect(
            hourCell("Thursday 24 December, 18:00, full"),
        ).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent(
            "Pick the hours you want.",
        );
    });

    it("takes the line away when Try again works", async () => {
        const user = userEvent.setup();
        answerWeek();
        renderPage();
        await weekIsShown();
        failWeek();
        later("2026-12-20T19:45:00Z");
        comeBack();
        await screen.findByRole("alert");
        answerWeek();

        await user.click(screen.getByRole("button", { name: "Try again" }));

        await weekIsShown();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
});

describe("the Day and Week buttons", () => {
    it("show the week first, and one day after the archer presses Day", async () => {
        const user = userEvent.setup();
        answerWeek();
        renderPage();
        const dayButton = screen.getByRole("button", { name: "Day" });
        const weekButton = screen.getByRole("button", { name: "Week" });
        await weekIsShown();
        expect(weekButton).toHaveAttribute("aria-pressed", "true");
        expect(dayButton).toHaveAttribute("aria-pressed", "false");
        expect(
            screen.queryByRole("group", { name: "Days" }),
        ).not.toBeInTheDocument();

        await user.click(dayButton);

        expect(
            screen.getByRole("heading", { name: "Sunday 20 December" }),
        ).toBeInTheDocument();
        expect(
            hourCell("Target 1a, Sunday 20 December, 20:00, free"),
        ).toBeInTheDocument();
        expect(dayButton).toHaveAttribute("aria-pressed", "true");
        expect(weekButton).toHaveAttribute("aria-pressed", "false");
    });
});

describe("day view", () => {
    async function openDayView(days?: Day[]) {
        const user = userEvent.setup();
        answerWeek(days);
        renderPage();
        await weekIsShown();
        await user.click(screen.getByRole("button", { name: "Day" }));
        return user;
    }

    const bookedCount = (time: string) =>
        screen.getByText(time).parentElement!.lastElementChild;

    it("has a button for each day, and shows the day that is pressed", async () => {
        const user = await openDayView();
        const days = within(screen.getByRole("group", { name: "Days" }));
        expect(
            days.getAllByRole("button").map((button) => button.textContent),
        ).toEqual([
            "Sun 20",
            "Mon 21",
            "Tue 22",
            "Wed 23",
            "Thu 24",
            "Fri 25",
            "Sat 26",
            "Sun 27",
        ]);
        expect(
            days.getByRole("button", { pressed: true }),
        ).toHaveAccessibleName("Sun 20");

        await user.click(days.getByRole("button", { name: "Tue 22" }));

        expect(
            days.getByRole("button", { pressed: true }),
        ).toHaveAccessibleName("Tue 22");
        expect(
            screen.getByRole("heading", { name: "Tuesday 22 December" }),
        ).toBeInTheDocument();
        expect(
            hourCell("Target 2b, Tuesday 22 December, 17:00, booked"),
        ).toBeInTheDocument();
    });

    it("says what is free, booked and past, and only a free hour works", async () => {
        const user = await openDayView();

        expect(
            hourCell("Target 2a, Sunday 20 December, 20:00, free"),
        ).toBeEnabled();
        expect(
            hourCell("Target 2a, Sunday 20 December, 19:00, past"),
        ).toBeDisabled();

        await user.click(screen.getByRole("button", { name: "Tue 22" }));
        expect(
            hourCell("Target 2a, Tuesday 22 December, 17:00, free"),
        ).toBeEnabled();
        expect(
            hourCell("Target 2b, Tuesday 22 December, 17:00, booked"),
        ).toBeDisabled();
    });

    it("counts the booked half-targets of each hour that has not passed", async () => {
        const user = await openDayView();
        expect(bookedCount("19:00")).toHaveTextContent("");
        expect(bookedCount("20:00")).toHaveTextContent("0");

        await user.click(screen.getByRole("button", { name: "Thu 24" }));

        expect(bookedCount("12:00")).toHaveTextContent("1");
        expect(bookedCount("17:00")).toHaveTextContent("5");
        expect(bookedCount("18:00")).toHaveTextContent("8");
    });

    // Spec 6.1 rule 8.
    it("shows the same hours as free as week view does", async () => {
        const user = await openDayView();
        const freeInDayView: string[] = [];
        for (const day of within(
            screen.getByRole("group", { name: "Days" }),
        ).getAllByRole("button")) {
            await user.click(day);
            for (const cell of document.querySelectorAll("main button")) {
                const [, target, hour] =
                    /^Target (..), (.*), free$/.exec(cell.ariaLabel ?? "") ??
                    [];
                if (hour !== undefined) {
                    freeInDayView.push(`${hour}, ${target}`);
                }
            }
        }

        await user.click(screen.getByRole("button", { name: "Week" }));
        const freeInWeekView = [
            ...document.querySelectorAll("main button"),
        ].flatMap((cell) => {
            const [, hour, targets] =
                /^(.*), free targets (.*)$/.exec(cell.ariaLabel ?? "") ?? [];
            return (
                targets?.split(", ").map((target) => `${hour}, ${target}`) ?? []
            );
        });

        // All the free hours of the example week.
        const freeHours = exampleWeek.flatMap((day) =>
            Object.values(day.free ?? {}).flat(),
        );
        expect(freeInWeekView).toHaveLength(freeHours.length);
        expect(freeInDayView.sort()).toEqual(freeInWeekView.sort());
    });

    it("explains the colours", async () => {
        await openDayView();

        // The last "Booked" is the heading of the count, which has a word and a square.
        expect(screen.getAllByText("Booked")).toHaveLength(2);
        for (const words of ["Free", "Your pick", "Past"]) {
            expect(screen.getByText(words)).toBeInTheDocument();
        }
    });

    it("shows the days and the hours while the week loads", async () => {
        const user = userEvent.setup();
        server.use(http.get("/api/week", () => new Promise(() => {})));
        renderPage();

        await user.click(screen.getByRole("button", { name: "Day" }));
        expect(
            screen.getAllByRole("button", { name: /loading$/ }),
        ).toHaveLength(
            // 8 half-targets in the 3 hours that are left today.
            8 * 3,
        );
        expect(
            hourCell("Target 1a, Sunday 20 December, 19:00, past"),
        ).toBeDisabled();
        await user.click(screen.getByRole("button", { name: "Tue 22" }));

        expect(
            hourCell("Target 1a, Tuesday 22 December, 17:00, loading"),
        ).toBeDisabled();
        expect(bookedCount("17:00")).toHaveTextContent("");
        expect(screen.getByRole("status")).toHaveTextContent(
            "Loading this week’s bookings…",
        );
    });

    it("says when the day did not load, and loads it with Try again", async () => {
        const user = await openDayView(without("2026-12-23"));
        // The other days show as usual.
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Wed 23" }));

        const alert = screen.getByRole("alert");
        expect(
            within(alert).getByRole("heading", { name: "Wed 23 didn’t load" }),
        ).toBeInTheDocument();
        expect(alert).toHaveTextContent("Try again, or pick another day.");
        expect(
            within(alert).getByRole("link", { name: "Open Picktime" }),
        ).toHaveAttribute("href", "https://www.picktime.com/thwac");
        expect(screen.queryByText("07:00")).not.toBeInTheDocument();

        answerWeek();
        await user.click(screen.getByRole("button", { name: "Try again" }));

        await screen.findByRole("button", {
            name: "Target 1a, Wednesday 23 December, 17:00, free",
        });
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "Wednesday 23 December" }),
        ).toHaveFocus();
    });

    it("says when Picktime is not answering, with no grid and no key", async () => {
        const user = userEvent.setup();
        failWeek();
        renderPage();
        await screen.findByRole("alert");

        await user.click(screen.getByRole("button", { name: "Day" }));

        expect(screen.getByRole("alert")).toHaveTextContent(
            "Picktime isn’t answering",
        );
        expect(screen.queryByText("07:00")).not.toBeInTheDocument();
        expect(screen.queryByText("Your pick")).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Tue 22" }),
        ).toBeInTheDocument();
    });
});

describe("the Book button", () => {
    it("does nothing while nothing is picked", async () => {
        answerWeek();

        renderPage();
        await weekIsShown();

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

    beforeEach(() => answerWeek());

    it("are empty on a first visit, with nothing to forget", async () => {
        renderPage();
        await screen.findByText("Pick the hours you want.");

        expectEmptyDetails();
    });

    it("fill in when they are saved, and Forget me clears them", async () => {
        const user = userEvent.setup();
        saveDetails(robin);
        renderPage();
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
        renderPage();
        await screen.findByText("Pick the hours you want.");

        await user.type(screen.getByLabelText("First name"), "Robin");

        expect(localStorage).toHaveLength(0);
    });

    it("start empty when the browser refuses to save", async () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("Access is denied.", "SecurityError");
        });

        renderPage();
        await screen.findByText("Pick the hours you want.");

        expectEmptyDetails();
    });
});
