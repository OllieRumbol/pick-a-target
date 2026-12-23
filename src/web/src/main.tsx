import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BookingPage } from "@/pages/booking/BookingPage";
import { createQueryClient } from "@/services/queryClient";
import "@/styles/fonts.css";
import "@/styles/tokens.css";
import "@/styles/global.css";

const root = document.getElementById("root");
if (root === null) {
    throw new Error("The page has no element with the id root.");
}

createRoot(root).render(
    <StrictMode>
        <QueryClientProvider client={createQueryClient()}>
            <BookingPage />
        </QueryClientProvider>
    </StrictMode>,
);
