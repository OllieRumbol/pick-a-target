import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Testing Library cleans up by itself only when Vitest globals are on, and they are off.
afterEach(() => {
    cleanup();
});

// jsdom has no layout, so it cannot scroll or say what is at a point. It cannot open a pop-up
// either. The browser tests cover all of these.
// Some tests run in Node, without a page.
if (typeof window !== "undefined") {
    window.scrollTo = () => {};
    document.elementFromPoint = () => null;
    Element.prototype.scrollIntoView = () => {};
    HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
        this.open = false;
        this.dispatchEvent(new Event("close"));
    };
}
