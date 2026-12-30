import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { emptyDetails } from "@/services/savedDetails";
import { YourDetails } from "./YourDetails";

function EmptyDetails() {
    const [details, setDetails] = useState(emptyDetails);

    return (
        <YourDetails
            details={details}
            onChange={setDetails}
            missing={[]}
            fieldRefs={{ firstName: null, lastName: null, email: null }}
            formId="details"
            onSubmit={() => {}}
        />
    );
}

describe("YourDetails", () => {
    it("starts empty, on 1a, and takes what the archer types", async () => {
        const user = userEvent.setup();
        render(<EmptyDetails />);
        const target = screen.getByRole("combobox", { name: "Your target" });
        expect(target).toHaveValue("1a");

        await user.type(screen.getByLabelText("First name"), "Robin");
        await user.type(screen.getByLabelText("Last name"), "Sample");
        await user.type(screen.getByLabelText("Email"), "robin@example.com");
        await user.selectOptions(target, "3a");

        expect(screen.getByLabelText("First name")).toHaveValue("Robin");
        expect(screen.getByLabelText("Last name")).toHaveValue("Sample");
        expect(screen.getByLabelText("Email")).toHaveValue("robin@example.com");
        expect(target).toHaveValue("3a");
    });

    it("offers the 8 half-targets, and no other choice", () => {
        render(<EmptyDetails />);

        expect(
            screen.getAllByRole("option").map((option) => option.textContent),
        ).toEqual(["1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b"]);
    });

    // Spec section 6.2: a name has at most 50 characters, and an email at most 254.
    it.each([
        { label: "First name", longest: 50 },
        { label: "Last name", longest: 50 },
        { label: "Email", longest: 254 },
    ])("$label stops at $longest characters", async ({ label, longest }) => {
        const user = userEvent.setup();
        render(<EmptyDetails />);
        const field = screen.getByLabelText<HTMLInputElement>(label);

        await user.click(field);
        await user.paste("a".repeat(longest + 1));

        expect(field.value).toHaveLength(longest);
    });

    // The browser fills them in by these names.
    it("tells the browser what each field is", () => {
        render(<EmptyDetails />);

        const autoComplete = (label: string) =>
            screen.getByLabelText(label).getAttribute("autocomplete");
        expect(autoComplete("First name")).toBe("given-name");
        expect(autoComplete("Last name")).toBe("family-name");
        expect(autoComplete("Email")).toBe("email");
        expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    });
});
