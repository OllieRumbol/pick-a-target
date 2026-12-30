import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    clearDetails,
    loadDetails,
    saveDetails,
    type Details,
} from "./savedDetails";

const storageKey = "pick-a-target.details";

const robin: Details = {
    firstName: "Robin",
    lastName: "Sample",
    email: "robin@example.com",
    target: "2b",
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("saved details", () => {
    it("are empty before anything is saved", () => {
        expect(loadDetails()).toBeNull();
    });

    it("come back as they were saved", () => {
        expect(saveDetails(robin)).toBe(true);

        expect(loadDetails()).toEqual(robin);
        expect(JSON.parse(localStorage.getItem(storageKey) ?? "")).toEqual(
            robin,
        );
    });

    it("are gone after they are cleared", () => {
        saveDetails(robin);

        clearDetails();

        expect(loadDetails()).toBeNull();
        expect(localStorage).toHaveLength(0);
    });

    it.each([
        ["text that is not JSON", "Robin"],
        ["null", "null"],
        ["a number", "7"],
        ["no first name", JSON.stringify({ ...robin, firstName: undefined })],
        ["no last name", JSON.stringify({ ...robin, lastName: undefined })],
        ["an email that is not text", JSON.stringify({ ...robin, email: 7 })],
        ["an unknown target", JSON.stringify({ ...robin, target: "5a" })],
    ])("are empty when the saved value is %s", (_, value) => {
        localStorage.setItem(storageKey, value);

        expect(loadDetails()).toBeNull();
    });

    it("cause no error when the browser refuses", () => {
        const refuse = () => {
            throw new DOMException("Access is denied.", "SecurityError");
        };
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
        vi.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);

        expect(loadDetails()).toBeNull();
        expect(saveDetails(robin)).toBe(false);
        expect(() => clearDetails()).not.toThrow();
    });
});
