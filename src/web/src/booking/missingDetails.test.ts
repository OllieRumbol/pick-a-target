import { describe, expect, it } from "vitest";
import type { Details } from "@/services/savedDetails";
import { findMissingDetails, trimDetails } from "./missingDetails";

const robin: Details = {
    firstName: "Robin",
    lastName: "Sample",
    email: "robin@example.com",
    target: "2b",
};

describe("findMissingDetails", () => {
    it("finds nothing when the details are complete", () => {
        expect(findMissingDetails(robin)).toEqual([]);
    });

    it("finds each detail that is empty or only spaces", () => {
        const spaces = { firstName: " ", lastName: "", email: "  " };

        expect(findMissingDetails({ ...robin, ...spaces })).toEqual([
            "firstName",
            "lastName",
            "email",
        ]);
    });

    // Spec section 6.2 rule 2.
    it.each([
        "robin",
        "robin@example",
        "@example.com",
        "robin@.",
        "robin@example.",
        "robin sample@example.com",
        "robin@exam ple.com",
        "robin@@example.com",
    ])("refuses the email %s", (email) => {
        expect(findMissingDetails({ ...robin, email })).toEqual(["email"]);
    });

    it.each(["r@e.c", "robin.sample+club@mail.example.co.uk", " a@b.co "])(
        "takes the email '%s'",
        (email) => {
            expect(findMissingDetails({ ...robin, email })).toEqual([]);
        },
    );
});

describe("trimDetails", () => {
    it("takes the spaces off the ends only", () => {
        const typed = {
            firstName: " Mary Ann ",
            lastName: "Sample ",
            email: " robin@example.com",
        };

        expect(trimDetails({ ...robin, ...typed })).toEqual({
            ...robin,
            firstName: "Mary Ann",
        });
    });
});
