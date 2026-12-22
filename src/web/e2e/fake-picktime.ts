// A fake Picktime for local runs and the browser tests (plan section 7.1).
// It answers the two calls in spec section 5, so that no local run reaches the real Picktime.
//
// Run it with `npm run fake`, or `npm run fake -- --slow` to make it as slow as the real one.

import { randomUUID } from "node:crypto";
import {
    createServer,
    type IncomingMessage,
    type Server,
    type ServerResponse,
} from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";

// The half-target ids in spec section 5.4.
export const halfTargets = [
    { name: "1a", id: "bb60b337-b8ad-4ac5-bf53-2a7a7eec345d" },
    { name: "1b", id: "ee03040a-c176-4c72-9219-12c1488f9591" },
    { name: "2a", id: "4b085024-7204-4293-9bf8-c4c65e1044b7" },
    { name: "2b", id: "48fcab1d-9b0b-4e2f-a539-b3d00364a0b5" },
    { name: "3a", id: "81f2dd0e-b8e5-4703-8ad6-6238cdf27282" },
    { name: "3b", id: "801cd1fc-aa49-44cb-8c19-7c511a8f2505" },
    { name: "4a", id: "611d086a-0cc7-419d-b40b-e73bc71add6c" },
    { name: "4b", id: "23c8f151-9003-4154-887d-44951ce474c2" },
];

// The invented token in local.settings.example.json. Any other token is refused,
// as Picktime refuses a bad one.
export const fakeScanToken = "fake-scan-token-for-local-runs";

export const defaultPort = 7072;

// Spec section 5: the 64 reads of a week took about 3 seconds together. The API makes
// 16 at a time, so each read here takes 750 ms. One booking takes about 6 to 7 seconds.
export const slowDelays = { readDelayMs: 750, bookDelayMs: 6500 };

const readPath = "/endpoint/1.0.0/ia/slots";
const bookPath = "/endpoint/1.0.0/ia/save/event";
const firstHour = 7;
const lastHour = 22;

export interface FakePicktimeOptions {
    readDelayMs?: number;
    bookDelayMs?: number;
    now?: () => Date;
}

export function createFakePicktime(options: FakePicktimeOptions = {}): Server {
    const readDelayMs = options.readDelayMs ?? 0;
    const bookDelayMs = options.bookDelayMs ?? 0;
    const now = options.now ?? (() => new Date());

    // The hours booked since the fake started, as "<half-target id>/<start time>".
    const booked = new Set<string>();

    function freeStartTimes(halfTargetIndex: number, date: string): number[] {
        const halfTargetId = halfTargets[halfTargetIndex].id;
        const dayOfMonth = Number(date.slice(6, 8));
        const londonNow = londonTimestamp(now());
        const free: number[] = [];

        for (let hour = firstHour; hour <= lastHour; hour++) {
            const startTime = Number(
                `${date}${String(hour).padStart(2, "0")}00`,
            );

            // Picktime leaves out an hour that has started, and an hour that is booked.
            const hasStarted = startTime <= londonNow;
            const isBooked =
                isBookedFromTheStart(halfTargetIndex, dayOfMonth, hour) ||
                booked.has(`${halfTargetId}/${startTime}`);

            if (!hasStarted && !isBooked) {
                free.push(startTime);
            }
        }

        return free;
    }

    async function answerRead(
        url: URL,
        response: ServerResponse,
    ): Promise<void> {
        await wait(readDelayMs);

        const halfTargetIndex = halfTargets.findIndex(
            (halfTarget) =>
                halfTarget.id === url.searchParams.get("schedulerId"),
        );
        const dateAndTime = url.searchParams.get("dateAndTime") ?? "";

        if (halfTargetIndex === -1 || !/^\d{8}0000$/.test(dateAndTime)) {
            sendJson(response, 200, {
                status: false,
                message: "Fake Picktime: unknown half-target or date",
            });
            return;
        }

        const data = freeStartTimes(halfTargetIndex, dateAndTime.slice(0, 8));
        sendJson(response, 200, {
            status: true,
            message: "Success",
            data,
            version: "1.0.0",
        });
    }

    async function answerBooking(
        request: IncomingMessage,
        response: ServerResponse,
    ): Promise<void> {
        const body = JSON.parse(await readBody(request)) as {
            resources?: string[];
            start_date_time?: number;
        };
        await wait(bookDelayMs);

        if (request.headers.scantoken !== fakeScanToken) {
            sendJson(response, 401, {
                status: false,
                message: "Auth token validation error",
            });
            return;
        }

        const halfTargetIndex = halfTargets.findIndex(
            (halfTarget) => halfTarget.id === body.resources?.[0],
        );
        const startTime = body.start_date_time ?? 0;

        if (halfTargetIndex === -1) {
            sendJson(response, 400, {
                status: false,
                message: "Fake Picktime: unknown half-target",
            });
            return;
        }

        const date = String(startTime).slice(0, 8);
        if (!freeStartTimes(halfTargetIndex, date).includes(startTime)) {
            sendJson(response, 200, {
                status: false,
                message:
                    "Another event or booking is overlapping with this time.",
            });
            return;
        }

        booked.add(`${halfTargets[halfTargetIndex].id}/${startTime}`);
        sendJson(response, 200, {
            status: true,
            message: "Appointment fixed",
            data: { id: randomUUID() },
        });
    }

    return createServer((request, response) => {
        const url = new URL(request.url ?? "/", "http://fake-picktime");

        let answer: Promise<void>;
        if (request.method === "GET" && url.pathname === readPath) {
            answer = answerRead(url, response);
        } else if (request.method === "POST" && url.pathname === bookPath) {
            answer = answerBooking(request, response);
        } else {
            answer = Promise.resolve(
                sendJson(response, 404, {
                    status: false,
                    message: "Fake Picktime: not found",
                }),
            );
        }

        answer.catch((error: unknown) => {
            console.error("Fake Picktime failed:", error);
            if (!response.headersSent) {
                sendJson(response, 500, {
                    status: false,
                    message: "Fake Picktime: error",
                });
            }
        });
    });
}

// About one hour in four is booked from the start. The pattern moves on one hour for each
// half-target and each day, so 1a and 3a have the same hours.
function isBookedFromTheStart(
    halfTargetIndex: number,
    dayOfMonth: number,
    hour: number,
): boolean {
    return (halfTargetIndex + dayOfMonth + hour) % 4 === 0;
}

// The time in London as a Picktime number, such as 202612221730 (spec section 5).
function londonTimestamp(time: Date): number {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(time);

    const part = (type: string) =>
        parts.find((p) => p.type === type)?.value ?? "";
    return Number(
        `${part("year")}${part("month")}${part("day")}${part("hour")}${part("minute")}`,
    );
}

function sendJson(
    response: ServerResponse,
    status: number,
    body: unknown,
): void {
    response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
    });
    response.end(JSON.stringify(body));
}

async function readBody(request: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
        chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks).toString("utf8");
}

if (import.meta.main) {
    const { values } = parseArgs({
        options: {
            slow: { type: "boolean", default: false },
            port: { type: "string", default: String(defaultPort) },
        },
    });

    const server = createFakePicktime(values.slow ? slowDelays : {});
    server.listen(Number(values.port), () => {
        console.log(
            `Fake Picktime is on http://localhost:${values.port}/${values.slow ? ", as slow as the real one" : ""}`,
        );
    });
}
