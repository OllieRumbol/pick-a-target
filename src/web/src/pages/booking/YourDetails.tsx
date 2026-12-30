import { useId, type Ref, type SubmitEvent } from "react";
import type { RequiredDetail } from "@/booking/missingDetails";
import type { Details } from "@/services/savedDetails";
import { halfTargetNames, type HalfTargetName } from "@/services/weekApi";
import layout from "@/styles/layout.module.css";
import styles from "./YourDetails.module.css";

export type FieldRefs = Record<RequiredDetail, Ref<HTMLInputElement>>;

type YourDetailsProps = {
    details: Details;
    onChange: (details: Details) => void;
    // The fields to mark, after Book was pressed without them.
    missing: RequiredDetail[];
    fieldRefs: FieldRefs;
    // The Book button is outside the form and names it, so Enter in a field presses Book.
    formId: string;
    onSubmit: () => void;
};

// The most that the API accepts (spec section 6.2). The fields stop there.
const longestName = 50;
const longestEmail = 254;

export function YourDetails({
    details,
    onChange,
    missing,
    fieldRefs,
    formId,
    onSubmit,
}: YourDetailsProps) {
    const targetId = useId();

    // Not a form action: React empties the form after one, and Your target then shows 1a.
    function submit(event: SubmitEvent) {
        event.preventDefault();
        onSubmit();
    }

    return (
        <section className={styles.band} aria-label="Your details">
            {/* The page has its own messages, so not the browser's. */}
            <form
                id={formId}
                className={`${layout.wrap} ${styles.fields}`}
                noValidate
                onSubmit={submit}
            >
                <TextField
                    label="First name"
                    type="text"
                    autoComplete="given-name"
                    maxLength={longestName}
                    value={details.firstName}
                    onChange={(firstName) =>
                        onChange({ ...details, firstName })
                    }
                    isMissing={missing.includes("firstName")}
                    inputRef={fieldRefs.firstName}
                />
                <TextField
                    label="Last name"
                    type="text"
                    autoComplete="family-name"
                    maxLength={longestName}
                    value={details.lastName}
                    onChange={(lastName) => onChange({ ...details, lastName })}
                    isMissing={missing.includes("lastName")}
                    inputRef={fieldRefs.lastName}
                />
                <TextField
                    className={styles.email}
                    label="Email"
                    type="email"
                    autoComplete="email"
                    maxLength={longestEmail}
                    value={details.email}
                    onChange={(email) => onChange({ ...details, email })}
                    isMissing={missing.includes("email")}
                    inputRef={fieldRefs.email}
                />
                <div className={`${styles.field} ${styles.target}`}>
                    <label htmlFor={targetId}>Your target</label>
                    <select
                        id={targetId}
                        value={details.target}
                        onChange={(event) =>
                            onChange({
                                ...details,
                                target: event.target.value as HalfTargetName,
                            })
                        }
                    >
                        {halfTargetNames.map((target) => (
                            <option key={target}>{target}</option>
                        ))}
                    </select>
                </div>
            </form>
        </section>
    );
}

type TextFieldProps = {
    className?: string;
    label: string;
    type: "text" | "email";
    autoComplete: string;
    maxLength: number;
    value: string;
    onChange: (value: string) => void;
    isMissing: boolean;
    inputRef: Ref<HTMLInputElement>;
};

function TextField({
    className = "",
    label,
    type,
    autoComplete,
    maxLength,
    value,
    onChange,
    isMissing,
    inputRef,
}: TextFieldProps) {
    const id = useId();

    return (
        <div className={`${styles.field} ${className}`}>
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                ref={inputRef}
                type={type}
                autoComplete={autoComplete}
                maxLength={maxLength}
                value={value}
                aria-invalid={isMissing}
                onChange={(event) => onChange(event.target.value)}
            />
        </div>
    );
}
