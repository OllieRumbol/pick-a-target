import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BookingPage } from "@/pages/booking/BookingPage";

const root = document.getElementById("root");
if (root === null) {
    throw new Error("The page has no element with the id root.");
}

createRoot(root).render(
    <StrictMode>
        <BookingPage />
    </StrictMode>,
);
