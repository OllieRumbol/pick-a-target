// From a press on Book to Done, and the picks that go before that (plan tests 18, 19, 20, 22
// and 32).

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
import { createQueryClient } from "@/services/queryClient";
import { loadDetails, saveDetails } from "@/services/savedDetails";
import type { Day, HalfTargetName } from "@/services/weekApi";
import { exampleWeek } from "@/test/exampleWeek";
import { BookingPage } from "./BookingPage";

const server = setupServer();

const robin = {
    firstName: "Robin",
    lastName: "Sample",
    email: "robin@example.com",
};
const tuesday = "Tuesday 22 December";

let reads: string[];

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
beforeEach(() => {
    localStorage.clear();
    reads = [];
    // Only the date is false, so waiting still works.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T19:30Z") });
});
afterEach(() => {
    server.resetHandlers();
    vi.useRealTimers();
    vi.restoreAllMocks();
});
afterAll(() => server.close());

// Notes the query of each read.
function answerWeek(days: Day[] = exampleWeek) {
    server.use(
        http.get("/api/week", ({ request }) => {
            reads.push(new URL(request.url).search);
            return HttpResponse.json({ days });
        }),
    );
}

// The example week, with more hours booked.
function withBooked(date: string, target: HalfTargetName, hours: number[]) {
    return exampleWeek.map((day) =>
        day.loaded && day.date === date
            ? {
                  ...day,
                  free: {
                      ...day.free,
                      [target]: day.free[target].filter(
                          (hour) => !hours.includes(hour),
                      ),
                  },
              }
            : day,
    );
}

type Sent = { date: string; hour: number; target: string };

// Each booking waits until the test answers it, in the order in which they came.
function holdBookings() {
    const sent: Sent[] = [];
    const answers: ((response: Response) => void)[] = [];
    server.use(
        http.post("/api/bookings", async ({ request }) => {
            sent.push((await request.json()) as Sent);
            return new Promise<Response>((resolve) => answers.push(resolve));
        }),
    );

    return {
        sent,
        async answer(body: object, status = 200) {
            await waitFor(() => expect(answers.length).toBeGreaterThan(0));
            answers.shift()!(HttpResponse.json(body, { status }));
        },
    };
}

function answerBookings(body: object = { outcome: "booked" }, status = 200) {
    const sent: Sent[] = [];
    server.use(
        http.post("/api/bookings", async ({ request }) => {
            sent.push((await request.json()) as Sent);
            return HttpResponse.json(body, { status });
        }),
    );
    return sent;
}

async function openPage(details: object | null = robin) {
    if (details !== null) {
        saveDetails({ ...robin, ...details, target: "2a" });
    }
    answerWeek();
    render(
        <QueryClientProvider client={createQueryClient()}>
            <BookingPage />
        </QueryClientProvider>,
    );
    await screen.findByText("Pick the hours you want.");
    return userEvent.setup();
}

const inWeek = (day: string, time: string) =>
    screen.getByRole("button", { name: new RegExp(`^${day}, ${time},`) });

async function pickHours(user: UserEvent, day: string, ...times: string[]) {
    for (const time of times) {
        await user.click(inWeek(day, time));
    }
}

const bookButton = () => screen.getByRole("button", { name: /^Book/ });
const popUp = () => screen.getByRole("dialog");
const rows = () =>
    within(popUp())
        .getAllByRole("listitem")
        .map((row) =>
            [...row.children].map((part) => part.textContent).join(": "),
        );
const doneButton = () => within(popUp()).findByRole("button", { name: "Done" });
const barStatus = () =>
    within(screen.getByRole("contentinfo")).getByRole("status");
const chips = () =>
    within(screen.getByRole("contentinfo"))
        .queryAllByRole("listitem")
        .map((chip) => chip.textContent.replace("×", ""));

function comeBackAt(time: string) {
    vi.setSystemTime(new Date(time));
    act(() => {
        document.dispatchEvent(
            new Event("visibilitychange", { bubbles: true }),
        );
    });
}

describe("booking the picks", () => {
    it("books one hour at a time, in time order, and shows each result", async () => {
        const user = await openPage();
        const bookings = holdBookings();
        await pickHours(user, "Thursday 24 December", "07:00");
        await pickHours(user, tuesday, "19:00", "18:00");

        await user.click(bookButton());

        expect(
            within(popUp()).getByRole("heading", { name: "Booking 3 hours" }),
        ).toBeInTheDocument();
        expect(rows()).toEqual([
            "Tue 22 Dec, 2a, 18:00: Booking…",
            "Tue 22 Dec, 2a, 19:00: Waiting",
            "Thu 24 Dec, 2a, 07:00: Waiting",
        ]);
        expect(within(popUp()).queryByRole("button")).not.toBeInTheDocument();

        await bookings.answer({ outcome: "taken" });
        await within(popUp()).findByText("Taken");
        expect(rows()).toEqual([
            "Tue 22 Dec, 2a, 18:00: Taken",
            "Tue 22 Dec, 2a, 19:00: Booking…",
            "Thu 24 Dec, 2a, 07:00: Waiting",
        ]);

        // The second was not sent before the first had its answer, and the third not yet.
        await waitFor(() => expect(bookings.sent).toHaveLength(2));
        await bookings.answer({ title: "Error." }, 500);
        await bookings.answer({ outcome: "booked" });
        await doneButton();

        expect(rows()).toEqual([
            "Tue 22 Dec, 2a, 18:00: Taken",
            "Tue 22 Dec, 2a, 19:00: Check email",
            "Thu 24 Dec, 2a, 07:00: Booked",
        ]);
        expect(
            within(popUp()).getByRole("heading", {
                name: "1 of 3 hours booked",
            }),
        ).toBeInTheDocument();
        expect(bookings.sent).toEqual([
            { ...robin, date: "2026-12-22", hour: 18, target: "2a" },
            { ...robin, date: "2026-12-22", hour: 19, target: "2a" },
            { ...robin, date: "2026-12-24", hour: 7, target: "2a" },
        ]);
    });

    it("sends each hour once for two presses", async () => {
        const user = await openPage();
        const sent = answerBookings();
        await pickHours(user, tuesday, "17:00", "18:00");

        // Both before the page can draw the pop-up.
        act(() => {
            fireEvent.click(bookButton());
            fireEvent.click(bookButton());
        });
        await doneButton();

        expect(sent.map(({ hour }) => hour)).toEqual([17, 18]);
    });

    it("does not close while it books", async () => {
        const user = await openPage();
        const bookings = holdBookings();
        await pickHours(user, tuesday, "17:00");
        await user.click(bookButton());

        expect(
            fireEvent(popUp(), new Event("cancel", { cancelable: true })),
        ).toBe(false);
        expect(popUp()).toHaveAttribute("closedby", "none");

        await bookings.answer({ outcome: "booked" });
        expect(await doneButton()).toHaveFocus();
        expect(
            fireEvent(popUp(), new Event("cancel", { cancelable: true })),
        ).toBe(true);
        expect(popUp()).toHaveAttribute("closedby", "closerequest");
    });

    it("opens again when an older browser closes it while it books", async () => {
        const user = await openPage();
        const bookings = holdBookings();
        await pickHours(user, tuesday, "17:00", "18:00");
        await user.click(bookButton());

        act(() => (popUp() as HTMLDialogElement).close());

        expect(popUp()).toHaveAttribute("open");
        expect(chips()).toEqual(["Tue 22, 2a, 17:00 to 19:00"]);
        await bookings.answer({ outcome: "booked" });
        await bookings.answer({ outcome: "taken" });
        await doneButton();
        expect(rows()).toEqual([
            "Tue 22 Dec, 2a, 17:00: Booked",
            "Tue 22 Dec, 2a, 18:00: Taken",
        ]);
    });

    it("clears the picks with Done, and reads the booked days again", async () => {
        const user = await openPage();
        answerBookings();
        await pickHours(user, tuesday, "17:00", "18:00");
        await pickHours(user, "Thursday 24 December", "07:00");
        await user.click(bookButton());
        const done = await doneButton();
        // Nothing is read before the pop-up closes.
        expect(reads).toEqual([""]);
        answerWeek(withBooked("2026-12-22", "2a", [17, 18]));

        await user.click(done);

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(chips()).toEqual([]);
        expect(barStatus()).toHaveFocus();
        await waitFor(() =>
            expect(inWeek(tuesday, "17:00")).toHaveAccessibleName(
                /free targets 1a, 3a/,
            ),
        );
        expect(reads).toEqual(["", "?fresh=2026-12-22,2026-12-24"]);
        expect(barStatus()).toHaveTextContent("Pick the hours you want.");

        // A later read has no new bookings, so it can use the shared copy.
        comeBackAt("2026-12-20T19:32Z");
        await waitFor(() => expect(reads).toHaveLength(3));
        expect(reads[2]).toBe("");
    });

    it("shows the new bookings before Picktime has answered", async () => {
        const user = await openPage();
        const bookings = holdBookings();
        await pickHours(user, tuesday, "17:00", "18:00", "19:00");
        await user.click(bookButton());
        await bookings.answer({ outcome: "booked" });
        await bookings.answer({ outcome: "taken" });
        await bookings.answer({ outcome: "notBooked" });
        const done = await doneButton();
        server.use(http.get("/api/week", () => new Promise(() => {})));

        await user.click(done);

        expect(barStatus()).toHaveTextContent("Loading this week’s bookings…");
        const without2a = /free targets (?!.*2a)/;
        expect(inWeek(tuesday, "17:00")).toHaveAccessibleName(without2a);
        expect(inWeek(tuesday, "18:00")).toHaveAccessibleName(without2a);
        expect(inWeek(tuesday, "19:00")).toHaveAccessibleName(/2a/);
    });

    it("asks for the booked days again when the read after Done fails", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const user = await openPage();
        answerBookings();
        await pickHours(user, tuesday, "17:00");
        await user.click(bookButton());
        const done = await doneButton();
        vi.setSystemTime(new Date("2026-12-20T19:31Z"));
        server.use(
            http.get("/api/week", () => HttpResponse.json({}, { status: 500 })),
        );
        await user.click(done);
        const tryAgain = await screen.findByRole("button", {
            name: "Try again",
        });
        // The old week stays, with its own time and the new booking.
        expect(screen.getByRole("alert")).toHaveTextContent(
            "These are from 19:30.",
        );
        expect(inWeek(tuesday, "17:00")).toHaveAccessibleName(
            /free targets 1a, 3a/,
        );
        answerWeek();

        await user.click(tryAgain);

        await waitFor(() => expect(reads).toEqual(["", "?fresh=2026-12-22"]));
    });

    it("asks for the days of both bookings when the first read failed", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const user = await openPage();
        answerBookings();
        await pickHours(user, tuesday, "17:00");
        await user.click(bookButton());
        const done = await doneButton();
        server.use(http.get("/api/week", () => HttpResponse.error()));
        await user.click(done);
        await screen.findByRole("button", { name: "Try again" });
        answerWeek();

        await pickHours(user, tuesday, "18:00");
        await pickHours(user, "Thursday 24 December", "07:00");
        await user.click(bookButton());
        await user.click(await doneButton());

        await waitFor(() =>
            expect(reads).toEqual(["", "?fresh=2026-12-22,2026-12-24"]),
        );
    });

    // Plan test 32.
    it.each([
        {
            body: { reason: "started" },
            status: 400,
            line: "Not booked: that hour has already started.",
        },
        {
            body: {},
            status: 429,
            line: "Not booked: that is a lot of hours in a short time. Wait 10 minutes, then try again.",
        },
    ])("has its own words for $status", async ({ body, status, line }) => {
        const user = await openPage();
        answerBookings(body, status);
        await pickHours(user, tuesday, "17:00");

        await user.click(bookButton());

        expect(await within(popUp()).findByText(line)).toBeInTheDocument();
        expect(rows()).toEqual(["Tue 22 Dec, 2a, 17:00: Not booked"]);
    });
});

describe("booking with details that are not right", () => {
    it("books nothing, marks the fields, and clears when they are complete", async () => {
        const user = await openPage(null);
        const sent = answerBookings();
        await pickHours(user, tuesday, "17:00");
        await user.type(screen.getByLabelText("Last name"), "Sample");
        await user.type(screen.getByLabelText("Email"), "robin@example");

        await user.click(bookButton());

        expect(barStatus()).toHaveTextContent(
            "Add your first name and email address at the top, then press Book again.",
        );
        const firstName = screen.getByLabelText("First name");
        const email = screen.getByLabelText("Email");
        expect(firstName).toBeInvalid();
        expect(firstName).toHaveFocus();
        expect(screen.getByLabelText("Last name")).toBeValid();
        expect(email).toBeInvalid();

        await user.type(firstName, "Robin");
        expect(firstName).toBeValid();
        expect(email).toBeInvalid();
        await user.type(email, ".com");
        expect(email).toBeValid();
        expect(barStatus()).toBeEmptyDOMElement();
        // The marks come back with the next press on Book, and not before.
        await user.type(email, "{Backspace>4/}");
        expect(email).toBeValid();

        expect(sent).toEqual([]);
        expect(localStorage).toHaveLength(0);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(chips()).toEqual(["Tue 22, 1a, 17:00 to 18:00"]);
    });

    it("forgets the problem with Clear", async () => {
        const user = await openPage(null);
        await pickHours(user, tuesday, "17:00");
        await user.click(bookButton());
        expect(screen.getByLabelText("Email")).toBeInvalid();

        await user.click(
            screen.getByRole("button", { name: "Clear all your picks" }),
        );

        expect(barStatus()).toHaveTextContent("Pick the hours you want.");
        expect(screen.getByLabelText("Email")).toBeValid();
        await pickHours(user, tuesday, "17:00");
        expect(barStatus()).toBeEmptyDOMElement();
    });
});

// Plan test 22.
describe("the details after a booking", () => {
    it("are saved without the spaces at their ends, and sent that way", async () => {
        const user = await openPage(null);
        const sent = answerBookings();
        await user.type(screen.getByLabelText("First name"), "Robin ");
        await user.type(screen.getByLabelText("Last name"), " Sample");
        await user.type(screen.getByLabelText("Email"), "robin@example.com");
        await user.selectOptions(screen.getByLabelText("Your target"), "2a");
        await pickHours(user, tuesday, "17:00");

        await user.click(bookButton());
        await user.click(await doneButton());

        expect(loadDetails()).toEqual({ ...robin, target: "2a" });
        expect(sent).toEqual([
            { ...robin, date: "2026-12-22", hour: 17, target: "2a" },
        ]);
        expect(
            screen.getByText("Your details are saved on this device only."),
        ).toBeInTheDocument();
    });

    it("are not called saved when the browser refuses", async () => {
        const user = await openPage(null);
        answerBookings();
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new DOMException("Full.", "QuotaExceededError");
        });
        await user.type(screen.getByLabelText("First name"), "Robin");
        await user.type(screen.getByLabelText("Last name"), "Sample");
        await user.type(screen.getByLabelText("Email"), "robin@example.com");
        await pickHours(user, tuesday, "17:00");

        await user.click(bookButton());
        await user.click(await doneButton());

        expect(
            screen.queryByRole("button", { name: "Forget me" }),
        ).not.toBeInTheDocument();
        expect(screen.getByLabelText("First name")).toHaveValue("Robin");
    });
});

// Plan test 20.
describe("coming back after a minute", () => {
    it("names the pick that someone booked, and keeps the others", async () => {
        const user = await openPage();
        await pickHours(user, tuesday, "17:00", "18:00");
        answerWeek(withBooked("2026-12-22", "2a", [18]));

        comeBackAt("2026-12-20T19:32Z");

        await waitFor(() =>
            expect(barStatus()).toHaveTextContent(
                "Tue 22, 2a, 18:00 has just been booked, so it is no longer in your picks.",
            ),
        );
        expect(chips()).toEqual(["Tue 22, 2a, 17:00 to 18:00"]);

        // The message goes with the next pick.
        await pickHours(user, tuesday, "19:00");
        expect(barStatus()).toBeEmptyDOMElement();
    });

    it("names the pick that has started", async () => {
        const user = await openPage();
        await pickHours(user, "Sunday 20 December", "20:00", "21:00");
        answerWeek(withBooked("2026-12-20", "2a", [20]));

        comeBackAt("2026-12-20T20:05Z");

        await waitFor(() =>
            expect(barStatus()).toHaveTextContent(
                "Sun 20, 2a, 20:00 has started, so it is no longer in your picks.",
            ),
        );
        expect(chips()).toEqual(["Sun 20, 2a, 21:00 to 22:00"]);
    });

    it("keeps a pick on a day that did not load", async () => {
        const user = await openPage();
        await pickHours(user, tuesday, "17:00");
        answerWeek(
            exampleWeek.map((day) =>
                day.date === "2026-12-22"
                    ? { date: day.date, loaded: false, free: null }
                    : day,
            ),
        );

        comeBackAt("2026-12-20T19:32Z");

        await screen.findByText(/^Tue 22 didn’t load/);
        expect(chips()).toEqual(["Tue 22, 2a, 17:00 to 18:00"]);
    });

    it("does not take the archer's own new bookings for lost picks", async () => {
        const user = await openPage();
        const bookings = holdBookings();
        await pickHours(user, tuesday, "17:00", "18:00");
        await user.click(bookButton());
        await bookings.answer({ outcome: "booked" });
        await within(popUp()).findByText("Booked");
        answerWeek(withBooked("2026-12-22", "2a", [17, 19]));

        comeBackAt("2026-12-20T19:32Z");
        await waitFor(() => expect(reads).toHaveLength(2));
        // 19:00 shows the new read. Both picks stay behind the pop-up.
        await waitFor(() =>
            expect(inWeek(tuesday, "19:00")).toHaveAccessibleName(
                /free targets (?!.*2a)/,
            ),
        );
        expect(chips()).toEqual(["Tue 22, 2a, 17:00 to 19:00"]);
        await bookings.answer({ outcome: "booked" });
        await user.click(await doneButton());

        await waitFor(() =>
            expect(barStatus()).toHaveTextContent("Pick the hours you want."),
        );
        expect(bookings.sent).toHaveLength(2);
    });

    it("says so even when the details also need work", async () => {
        const user = await openPage(null);
        await pickHours(user, tuesday, "17:00", "19:00");
        await user.click(bookButton());
        answerWeek(withBooked("2026-12-22", "1a", [17]));

        comeBackAt("2026-12-20T19:32Z");

        await waitFor(() =>
            expect(barStatus()).toHaveTextContent(
                "Tue 22, 1a, 17:00 has just been booked",
            ),
        );
        await user.click(bookButton());
        expect(barStatus()).toHaveTextContent(
            "Add your first name, last name and email address at the top",
        );
    });
});
