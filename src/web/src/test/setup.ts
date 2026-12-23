import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Testing Library cleans up by itself only when Vitest globals are on, and they are off.
afterEach(() => {
    cleanup();
});

// jsdom has no layout, so it cannot scroll. The browser tests cover the scrolling.
// Some tests run in Node, without a page.
if (typeof window !== "undefined") {
    Element.prototype.scrollIntoView = () => {};
    window.scrollTo = () => {};
}
