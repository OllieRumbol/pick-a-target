import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Testing Library cleans up by itself only when Vitest globals are on, and they are off.
afterEach(() => {
    cleanup();
});

// jsdom has no layout, so it cannot scroll or say what is at a point. The browser tests cover
// both.
// Some tests run in Node, without a page.
if (typeof window !== "undefined") {
    window.scrollTo = () => {};
    document.elementFromPoint = () => null;
}
