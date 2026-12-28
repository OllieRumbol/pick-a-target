import { QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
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
import type { YourTarget } from "@/booking/hours";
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

const barStatus = () =>
    within(screen.getByRole("contentinfo")).getByRole("status");

// An hour at the side of the grid, and not in the list of a time field.
const queryHour = (time: string) =>
    screen.queryByText(time, { ignore: "option" });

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

        expect(barStatus()).toHaveTextContent("Loading this week’s bookings…");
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
        expect(barStatus()).toHaveTextContent(
            "Booking isn’t possible right now.",
        );
        expect(screen.getByRole("button", { name: "Book" })).toBeDisabled();
        // No grid and no key.
        expect(queryHour("07:00")).not.toBeInTheDocument();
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
        expect(barStatus()).toHaveTextContent("Pick the hours you want.");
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
        const oneDayHour = "Target 1a, Sunday 20 December, 20:00, free";
        expect(
            screen.queryByRole("button", { name: oneDayHour }),
        ).not.toBeInTheDocument();
        // The only day buttons are the ones in "Add hours by day and time".
        expect(
            within(
                screen.getByRole("region", {
                    name: "Add hours by day and time",
                }),
            ).getByRole("group", { name: "Days" }),
        ).toBe(screen.getByRole("group", { name: "Days" }));

        await user.click(dayButton);

        expect(
            screen.getByRole("heading", { name: "Sunday 20 December" }),
        ).toBeInTheDocument();
        expect(hourCell(oneDayHour)).toBeInTheDocument();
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
        queryHour(time)!.parentElement!.lastElementChild;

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
        expect(barStatus()).toHaveTextContent("Loading this week’s bookings…");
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
        expect(queryHour("07:00")).not.toBeInTheDocument();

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
        expect(queryHour("07:00")).not.toBeInTheDocument();
        expect(screen.queryByText("Your pick")).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Tue 22" }),
        ).toBeInTheDocument();
    });
});

async function openPage(target: YourTarget = "2b", days?: Day[]) {
    const user = userEvent.setup();
    saveDetails({
        firstName: "Robin",
        lastName: "Sample",
        email: "robin@example.com",
        target,
    });
    answerWeek(days);
    renderPage();
    await weekIsShown();
    return user;
}

// The words after the day and the hour differ, so this looks at the start.
const inWeek = (day: string, time: string) =>
    screen.getByRole("button", { name: new RegExp(`^${day}, ${time},`) });

const chips = () =>
    screen
        .queryAllByRole("listitem")
        .map((chip) => chip.textContent.replace("×", ""));

describe("picking hours", () => {
    const tuesday = "Tuesday 22 December";

    it("picks an hour with a click, and unpicks it with the next", async () => {
        const user = await openPage();

        await user.click(inWeek(tuesday, "10:00"));

        const picked = hourCell(`${tuesday}, 10:00, your pick, target 2b`);
        expect(picked).toHaveTextContent("2b");
        expect(picked).toHaveAttribute("aria-pressed", "true");
        expect(chips()).toEqual(["Tue 22, 2b, 10:00 to 11:00"]);

        await user.click(picked);

        expect(inWeek(tuesday, "10:00")).toHaveAccessibleName(
            /free targets 1a, 1b, 2a, 2b/,
        );
        expect(inWeek(tuesday, "10:00")).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(chips()).toEqual([]);
        expect(barStatus()).toHaveTextContent("Pick the hours you want.");
    });

    it.each(["{Enter}", " "])(
        "picks and unpicks with the key '%s', and keeps its place",
        async (key) => {
            const user = await openPage();
            // The keyboard also works after the mouse.
            await user.click(inWeek(tuesday, "07:00"));
            inWeek(tuesday, "10:00").focus();

            await user.keyboard(key);
            expect(inWeek(tuesday, "10:00")).toHaveAccessibleName(/your pick/);
            expect(inWeek(tuesday, "10:00")).toHaveFocus();

            await user.keyboard(key);
            expect(inWeek(tuesday, "10:00")).toHaveAccessibleName(/free/);
            expect(inWeek(tuesday, "10:00")).toHaveFocus();
        },
    );

    it("picks and unpicks with a finger, one hour for each tap", async () => {
        const user = await openPage();
        const tap = (time: string) =>
            user.pointer({
                keys: "[TouchA]",
                target: inWeek(tuesday, time),
            });

        await tap("10:00");
        await tap("13:00");
        expect(chips()).toEqual([
            "Tue 22, 2b, 10:00 to 11:00",
            "Tue 22, 2b, 13:00 to 14:00",
        ]);

        await tap("10:00");
        expect(chips()).toEqual(["Tue 22, 2b, 13:00 to 14:00"]);
    });

    // React Aria lists what screen readers send, in isVirtualEvent.ts and usePress.ts.
    describe("with a screen reader", () => {
        const mouse = { pointerType: "mouse", button: 0 };

        it("picks once for a press that looks like a mouse", async () => {
            await openPage();
            const hour = inWeek(tuesday, "10:00");

            fireEvent.pointerDown(hour, {
                ...mouse,
                buttons: 1,
                width: 1,
                height: 1,
            });
            fireEvent.pointerUp(hour, mouse);
            fireEvent.click(hour, { detail: 0 });

            expect(chips()).toEqual(["Tue 22, 2b, 10:00 to 11:00"]);
        });

        it("picks the hour of the click, when the press is in the wrong place", async () => {
            await openPage();

            fireEvent.pointerDown(inWeek(tuesday, "13:00"), {
                ...mouse,
                buttons: 1,
                width: 0,
                height: 0,
            });
            fireEvent.click(inWeek(tuesday, "10:00"), { detail: 1 });

            expect(chips()).toEqual(["Tue 22, 2b, 10:00 to 11:00"]);
        });

        it("picks for a click with no press before it, also after the mouse", async () => {
            const user = await openPage();
            await user.click(inWeek(tuesday, "10:00"));

            fireEvent.click(inWeek(tuesday, "11:00"), { detail: 1 });

            expect(chips()).toEqual(["Tue 22, 2b, 10:00 to 12:00"]);
        });
    });

    it("picks nothing with the right button of the mouse", async () => {
        const user = await openPage();

        await user.pointer({
            keys: "[MouseRight]",
            target: inWeek(tuesday, "10:00"),
        });

        expect(chips()).toEqual([]);
    });

    it("picks nothing in an hour that is full or past", async () => {
        const user = await openPage();

        await user.click(inWeek("Thursday 24 December", "18:00"));
        await user.click(inWeek("Sunday 20 December", "19:00"));

        expect(chips()).toEqual([]);
    });

    it("picks nothing on a day that did not load", async () => {
        const user = await openPage("2b", without("2026-12-22"));

        await user.click(inWeek(tuesday, "10:00"));

        expect(chips()).toEqual([]);
    });

    it("uses Your target as it is now, and another one where it is booked", async () => {
        const user = await openPage("2b");
        // 2b is booked. 2a is free all evening, but 1a is booked at 18:00.
        await user.click(inWeek(tuesday, "19:00"));
        await user.selectOptions(screen.getByLabelText("Your target"), "4b");
        await user.click(inWeek(tuesday, "10:00"));

        expect(chips()).toEqual([
            "Tue 22, 4b, 10:00 to 11:00",
            "Tue 22, 2a, 19:00 to 20:00",
        ]);
    });

    // Spec 6.1 rule 8, and plan test 31.
    it("shows a pick from one view in the other", async () => {
        const user = await openPage();
        await user.click(inWeek(tuesday, "10:00"));

        await user.click(screen.getByRole("button", { name: "Open Tue 22" }));
        const picked = hourCell(`Target 2b, ${tuesday}, 10:00, your pick`);
        expect(picked).toHaveAttribute("aria-pressed", "true");
        expect(hourCell(`Target 2a, ${tuesday}, 10:00, free`)).toHaveAttribute(
            "aria-pressed",
            "false",
        );

        // In day view the archer picks the exact half-target.
        await user.click(hourCell(`Target 4b, ${tuesday}, 10:00, free`));
        await user.click(hourCell(`Target 3a, ${tuesday}, 11:00, free`));
        await user.click(screen.getByRole("button", { name: "Week" }));

        expect(
            hourCell(`${tuesday}, 10:00, your pick, targets 2b, 4b`),
        ).toBeInTheDocument();
        expect(
            hourCell(`${tuesday}, 11:00, your pick, target 3a`),
        ).toBeInTheDocument();

        // One press in week view takes away both.
        await user.click(inWeek(tuesday, "10:00"));
        expect(chips()).toEqual(["Tue 22, 3a, 11:00 to 12:00"]);
    });

    it.each([
        { targets: ["2a"], text: "2a", spoken: "target 2a" },
        { targets: ["2b", "2a"], text: "2a 2b", spoken: "targets 2a, 2b" },
        {
            targets: ["4b", "2a", "3a"],
            text: "2a +2",
            spoken: "targets 2a, 3a, 4b",
        },
    ])(
        "shows $text in week view for the picks $targets",
        async ({ targets, text, spoken }) => {
            const user = await openPage();
            await user.click(
                screen.getByRole("button", { name: "Open Tue 22" }),
            );
            for (const target of targets) {
                await user.click(
                    hourCell(`Target ${target}, ${tuesday}, 10:00, free`),
                );
            }
            await user.click(screen.getByRole("button", { name: "Week" }));

            expect(
                hourCell(`${tuesday}, 10:00, your pick, ${spoken}`),
            ).toHaveTextContent(text);
        },
    );

    it("counts a picked half-target as not booked in day view", async () => {
        const user = await openPage();
        await user.click(inWeek(tuesday, "18:00"));
        await user.click(screen.getByRole("button", { name: "Open Tue 22" }));

        expect(
            queryHour("18:00")!.parentElement!.lastElementChild,
        ).toHaveTextContent("4");
    });

    describe("in the Book bar", () => {
        async function pickHours(user: UserEvent, ...times: string[]) {
            for (const time of times) {
                await user.click(inWeek(tuesday, time));
            }
        }

        it("counts the hours on the button, and is grey with none", async () => {
            const user = await openPage();
            expect(screen.getByRole("button", { name: "Book" })).toBeDisabled();
            expect(
                screen.queryByRole("button", { name: "Clear all your picks" }),
            ).not.toBeInTheDocument();

            await pickHours(user, "10:00");
            expect(
                screen.getByRole("button", { name: "Book 1 hour" }),
            ).toBeEnabled();

            await pickHours(user, "11:00");
            expect(
                screen.getByRole("button", { name: "Book 2 hours" }),
            ).toBeEnabled();
        });

        // Plan test 29.
        it("removes one run with its ×, and moves the keyboard to the next", async () => {
            const user = await openPage();
            await pickHours(user, "07:00", "09:00", "10:00", "13:00");
            expect(chips()).toEqual([
                "Tue 22, 2b, 07:00 to 08:00",
                "Tue 22, 2b, 09:00 to 11:00",
                "Tue 22, 2b, 13:00 to 14:00",
            ]);
            const remove = (hours: string) =>
                screen.getByRole("button", {
                    name: `Remove ${tuesday}, target 2b, ${hours}`,
                });

            await user.click(remove("09:00 to 11:00"));
            expect(chips()).toEqual([
                "Tue 22, 2b, 07:00 to 08:00",
                "Tue 22, 2b, 13:00 to 14:00",
            ]);
            expect(remove("13:00 to 14:00")).toHaveFocus();

            // The last chip has none after it.
            await user.click(remove("13:00 to 14:00"));
            expect(remove("07:00 to 08:00")).toHaveFocus();

            await user.click(remove("07:00 to 08:00"));
            expect(chips()).toEqual([]);
            expect(barStatus()).toHaveFocus();
        });

        it("removes every pick with Clear, and no booked hour", async () => {
            const user = await openPage();
            const names = () =>
                screen
                    .getAllByRole("button", { name: /December, / })
                    .map((cell) => cell.ariaLabel);
            const before = names();
            await pickHours(user, "10:00", "17:00");
            await user.click(inWeek("Saturday 26 December", "19:00"));
            expect(chips()).toHaveLength(3);

            await user.click(
                screen.getByRole("button", { name: "Clear all your picks" }),
            );

            expect(chips()).toEqual([]);
            expect(names()).toEqual(before);
            expect(barStatus()).toHaveFocus();
            expect(screen.getByRole("button", { name: "Book" })).toBeDisabled();
        });

        it("warns for more than 3 hours in a row, and can still book", async () => {
            const user = await openPage();
            await pickHours(user, "10:00", "11:00", "12:00", "17:00", "18:00");
            await pickHours(user, "19:00");
            expect(barStatus()).toBeEmptyDOMElement();

            await pickHours(user, "20:00");

            expect(barStatus()).toHaveTextContent(
                "Tuesday 22 December has more than 3 hours in a row. The club asks for 3-hour blocks. You can still book.",
            );
            expect(
                screen.getByRole("button", { name: "Book 7 hours" }),
            ).toBeEnabled();

            await pickHours(user, "20:00");
            expect(barStatus()).toBeEmptyDOMElement();
        });
    });
});

describe("adding hours by day and time", () => {
    const card = () =>
        screen.queryByRole("region", { name: "Add hours by day and time" });
    const inCard = () => within(card()!);
    const addButton = () =>
        inCard().getByRole("button", { name: "Add these hours" });
    const message = () => inCard().getByRole("status");
    const pressedDays = () =>
        inCard()
            .queryAllByRole("button", { pressed: true })
            .map((day) => day.textContent);

    async function addHours(
        user: UserEvent,
        days: string[],
        from: string,
        to: string,
    ) {
        for (const day of days) {
            await user.click(inCard().getByRole("button", { name: day }));
        }
        await user.selectOptions(inCard().getByLabelText("From"), from);
        await user.selectOptions(inCard().getByLabelText("to"), to);
        await user.click(addButton());
    }

    it("adds to the picks, says what happened, and is ready for the next add", async () => {
        const user = await openPage();
        await user.click(inWeek("Monday 21 December", "07:00"));

        await addHours(user, ["Thu 24", "Tue 22"], "17:00", "20:00");

        expect(message()).toHaveTextContent(
            /^Added 4 hours\. Tue 22: on 2a, as 2b is booked\. Thu 24: on 1b, as 2b is booked, 18:00 and 19:00 are full\.$/,
        );
        expect(chips()).toEqual([
            "Mon 21, 2b, 07:00 to 08:00",
            "Tue 22, 2a, 17:00 to 20:00",
            "Thu 24, 1b, 17:00 to 18:00",
        ]);
        expect(pressedDays()).toEqual([]);
        expect(addButton()).toBeDisabled();
        expect(message()).toHaveFocus();
        expect(inCard().getByLabelText("From")).toHaveDisplayValue("17:00");
        expect(inCard().getByLabelText("to")).toHaveDisplayValue("20:00");
    });

    it("uses Your target as it is now", async () => {
        const user = await openPage();
        await user.selectOptions(screen.getByLabelText("Your target"), "4a");

        await addHours(user, ["Wed 23"], "07:00", "09:00");

        expect(chips()).toEqual(["Wed 23, 4a, 07:00 to 09:00"]);
    });

    it("names the hours that have passed today", async () => {
        const user = await openPage();

        await addHours(user, ["Sun 20"], "18:00", "21:00");

        expect(message()).toHaveTextContent(
            "Added 1 hour. Sun 20: 18:00 and 19:00 have passed.",
        );
    });

    it("says when a day did not load, and adds the other days", async () => {
        const user = await openPage("2b", without("2026-12-23"));

        await addHours(user, ["Tue 22", "Wed 23"], "07:00", "08:00");

        expect(message()).toHaveTextContent(
            "Added 1 hour. Wed 23 didn’t load.",
        );
    });

    it("needs a day, and a second press takes it back", async () => {
        const user = await openPage();
        const tuesday = inCard().getByRole("button", { name: "Tue 22" });
        expect(addButton()).toBeDisabled();

        await user.click(tuesday);
        expect(pressedDays()).toEqual(["Tue 22"]);
        expect(addButton()).toBeEnabled();

        await user.click(tuesday);
        expect(pressedDays()).toEqual([]);
        expect(addButton()).toBeDisabled();
    });

    it("cannot add while the week loads, but takes the days", async () => {
        const user = userEvent.setup();
        let answer = () => {};
        const isReady = new Promise<void>((done) => (answer = done));
        server.use(
            http.get("/api/week", async () => {
                await isReady;
                return HttpResponse.json({ days: exampleWeek });
            }),
        );
        renderPage();

        await user.click(inCard().getByRole("button", { name: "Tue 22" }));
        expect(pressedDays()).toEqual(["Tue 22"]);
        expect(addButton()).toBeDisabled();

        answer();
        await weekIsShown();
        expect(addButton()).toBeEnabled();
    });

    it("starts at 17:00 to 20:00, and keeps to later than From", async () => {
        const user = await openPage();
        const from = inCard().getByLabelText("From");
        const to = inCard().getByLabelText("to");
        const optionsOf = (field: HTMLElement) =>
            within(field)
                .getAllByRole("option")
                .map((option) => option.textContent);
        expect(from).toHaveDisplayValue("17:00");
        expect(to).toHaveDisplayValue("20:00");
        expect([optionsOf(from)[0], optionsOf(from).at(-1)]).toEqual([
            "07:00",
            "22:00",
        ]);
        expect([optionsOf(to)[0], optionsOf(to).at(-1)]).toEqual([
            "08:00",
            "23:00",
        ]);

        await user.selectOptions(from, "20:00");
        expect(to).toHaveDisplayValue("21:00");

        await user.selectOptions(to, "10:00");
        expect(from).toHaveDisplayValue("09:00");

        await user.selectOptions(from, "07:00");
        expect(to).toHaveDisplayValue("10:00");
    });

    it("lets go of a day that is over", async () => {
        const user = await openPage();
        await user.click(inCard().getByRole("button", { name: "Sun 20" }));
        expect(addButton()).toBeEnabled();

        // The same week from Monday, after midnight.
        answerWeek(exampleWeek.slice(1));
        vi.setSystemTime(new Date("2026-12-21T00:01:00Z"));
        comeBack();
        await waitFor(() =>
            expect(
                inCard().queryByRole("button", { name: "Sun 20" }),
            ).not.toBeInTheDocument(),
        );

        expect(addButton()).toBeDisabled();
    });

    it("is in week view only, and keeps the days and times", async () => {
        const user = await openPage();
        await user.click(inCard().getByRole("button", { name: "Tue 22" }));
        await user.selectOptions(inCard().getByLabelText("From"), "18:00");

        await user.click(screen.getByRole("button", { name: "Day" }));
        expect(card()).not.toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Week" }));
        expect(pressedDays()).toEqual(["Tue 22"]);
        expect(inCard().getByLabelText("From")).toHaveDisplayValue("18:00");
    });

    it("is not there when Picktime is down", async () => {
        failWeek();
        renderPage();

        await screen.findByText("Picktime isn’t answering");

        expect(card()).not.toBeInTheDocument();
    });

    it("loses its message with Clear, and keeps it with ×", async () => {
        const user = await openPage();
        await addHours(user, ["Tue 22", "Fri 25"], "07:00", "08:00");

        await user.click(
            screen.getAllByRole("button", { name: /^Remove / })[0],
        );
        expect(message()).toHaveTextContent("Added 2 hours.");

        await user.click(
            screen.getByRole("button", { name: "Clear all your picks" }),
        );
        expect(message()).toBeEmptyDOMElement();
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
