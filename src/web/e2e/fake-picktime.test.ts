// @vitest-environment node
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import {
    createFakePicktime,
    fakeScanToken,
    halfTargets,
    type FakePicktimeOptions,
} from "./fake-picktime.ts";

// 10:30 in London on Tuesday 22 December 2026 (winter, so London time is UTC).
const tuesdayMorning = new Date("2026-12-22T10:30:00Z");
const halfTarget1a = halfTargets[0].id;

let server: Server | undefined;

afterEach(() => {
    server?.close();
    server = undefined;
});

async function start(options: FakePicktimeOptions = {}): Promise<string> {
    const fake = createFakePicktime({ now: () => tuesdayMorning, ...options });
    server = fake;
    await new Promise<void>((resolve) => fake.listen(0, resolve));
    return `http://localhost:${(fake.address() as AddressInfo).port}`;
}

async function read(baseUrl: string, schedulerId: string, day: string) {
    const query = new URLSearchParams({
        schedulerId,
        dateAndTime: `${day}0000`,
    });
    const response = await fetch(
        `${baseUrl}/endpoint/1.0.0/ia/slots?${query.toString()}`,
    );
    return {
        status: response.status,
        body: (await response.json()) as unknown,
    };
}

async function book(baseUrl: string, startTime: number, token = fakeScanToken) {
    const response = await fetch(`${baseUrl}/endpoint/1.0.0/ia/save/event`, {
        method: "POST",
        headers: {
            "content-type": "application/json; charset=utf-8",
            scantoken: token,
        },
        body: JSON.stringify({
            resources: [halfTarget1a],
            start_date_time: startTime,
        }),
    });
    return {
        status: response.status,
        body: (await response.json()) as unknown,
    };
}

describe("fake Picktime", () => {
    it("answers a read with the free hours, without the hours that have started or are booked", async () => {
        const baseUrl = await start();

        const today = await read(baseUrl, halfTarget1a, "20261222");
        const tomorrow = await read(baseUrl, halfTarget1a, "20261223");

        // 07:00 to 10:00 have started. 14:00, 18:00 and 22:00 are booked from the start.
        expect(today).toEqual({
            status: 200,
            body: {
                status: true,
                message: "Success",
                data: [
                    202612221100, 202612221200, 202612221300, 202612221500,
                    202612221600, 202612221700, 202612221900, 202612222000,
                    202612222100,
                ],
                version: "1.0.0",
            },
        });
        // 09:00, 13:00, 17:00 and 21:00 are booked from the start.
        expect(tomorrow.body).toMatchObject({
            data: [
                202612230700, 202612230800, 202612231000, 202612231100,
                202612231200, 202612231400, 202612231500, 202612231600,
                202612231800, 202612231900, 202612232000, 202612232200,
            ],
        });
    });

    it("books a free hour, and leaves it out of the next read", async () => {
        const baseUrl = await start();

        const booking = await book(baseUrl, 202612221700);
        const today = await read(baseUrl, halfTarget1a, "20261222");

        expect(booking.status).toBe(200);
        expect(booking.body).toMatchObject({
            status: true,
            message: "Appointment fixed",
        });
        expect(booking.body).toHaveProperty("data.id");
        expect(today.body).toMatchObject({ status: true });
        expect((today.body as { data: number[] }).data).not.toContain(
            202612221700,
        );
    });

    it.each([
        { case: "booked from the start", startTime: 202612221800 },
        { case: "started", startTime: 202612221000 },
    ])("answers taken for an hour that is $case", async ({ startTime }) => {
        const baseUrl = await start();

        const booking = await book(baseUrl, startTime);

        expect(booking).toEqual({
            status: 200,
            body: {
                status: false,
                message:
                    "Another event or booking is overlapping with this time.",
            },
        });
    });

    it("answers taken for an hour that was booked before", async () => {
        const baseUrl = await start();
        await book(baseUrl, 202612221700);

        const second = await book(baseUrl, 202612221700);

        expect(second.body).toMatchObject({ status: false });
    });

    it("refuses a booking with another token, and does not book the hour", async () => {
        const baseUrl = await start();

        const booking = await book(baseUrl, 202612221700, "another-token");
        const today = await read(baseUrl, halfTarget1a, "20261222");

        expect(booking).toEqual({
            status: 401,
            body: { status: false, message: "Auth token validation error" },
        });
        expect((today.body as { data: number[] }).data).toContain(202612221700);
    });

    it("answers status false for an unknown half-target", async () => {
        const baseUrl = await start();

        const answer = await read(baseUrl, "not-a-half-target", "20261222");

        expect(answer.body).toMatchObject({ status: false });
    });

    it("waits before each answer when it is slow", async () => {
        const baseUrl = await start({ readDelayMs: 200, bookDelayMs: 300 });

        const readStarted = performance.now();
        await read(baseUrl, halfTarget1a, "20261222");
        const readMs = performance.now() - readStarted;

        const bookStarted = performance.now();
        await book(baseUrl, 202612221700);
        const bookMs = performance.now() - bookStarted;

        // Timers can fire a little early, so allow 10 ms.
        expect(readMs).toBeGreaterThanOrEqual(190);
        expect(bookMs).toBeGreaterThanOrEqual(290);
    });

    it("answers 404 for any other call", async () => {
        const baseUrl = await start();

        const response = await fetch(`${baseUrl}/endpoint/1.0.0/ia/event/123`, {
            method: "DELETE",
        });

        expect(response.status).toBe(404);
    });
});
