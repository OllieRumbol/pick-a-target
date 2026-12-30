// The details that an archer has to put right before booking (spec section 6.2 rule 2). The
// fields stop at the longest name and email, so this does not look at the length.

import type { Details } from "@/services/savedDetails";

export type RequiredDetail = "firstName" | "lastName" | "email";

// The same form as the API checks.
const emailForm = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// In the order of the fields on the page.
export function findMissingDetails(details: Details): RequiredDetail[] {
    const { firstName, lastName, email } = trimDetails(details);
    const missing: RequiredDetail[] = [];

    if (firstName === "") {
        missing.push("firstName");
    }
    if (lastName === "") {
        missing.push("lastName");
    }
    if (!emailForm.test(email)) {
        missing.push("email");
    }

    return missing;
}

// A phone often adds a space after a word that it fills in.
export function trimDetails(details: Details): Details {
    return {
        ...details,
        firstName: details.firstName.trim(),
        lastName: details.lastName.trim(),
        email: details.email.trim(),
    };
}
