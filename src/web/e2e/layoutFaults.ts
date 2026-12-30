import type { Page } from "@playwright/test";

// The layout faults that the design was checked for (design section 9). Empty when there
// are none. It is also for the page behind the pop-up.
export function findLayoutFaults(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const faults: string[] = [];
        const root = document.documentElement;

        // The body clips what is too wide, so its own width is checked as well.
        const widest = Math.max(root.scrollWidth, document.body.scrollWidth);
        if (widest > root.clientWidth) {
            faults.push(`sideways scroll: ${widest} px`);
        }

        const texts = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT,
        );
        while (texts.nextNode()) {
            const text = texts.currentNode as Text;
            const parent = text.parentElement;
            const words = text.data.trim();
            if (
                words === "" ||
                parent === null ||
                parent.matches("option, script, style")
            ) {
                continue;
            }

            const range = document.createRange();
            range.selectNodeContents(text);
            const lines = [...range.getClientRects()].filter(
                (line) => line.width > 0,
            );
            const box = parent.getBoundingClientRect();
            // The picks in the Book bar scroll sideways, so they can be outside the screen.
            const canScroll = parent.closest("footer ul") !== null;

            if (parseFloat(getComputedStyle(parent).fontSize) < 13) {
                faults.push(`text under 13 px: ${words}`);
            }
            if (
                lines.some(
                    (line) =>
                        line.left < box.left - 1 ||
                        line.right > box.right + 1 ||
                        (!canScroll &&
                            (line.left < 0 || line.right > root.clientWidth)),
                )
            ) {
                faults.push(`text outside its box: ${words}`);
            }
            if (
                parent.matches("button, label, h1, dialog li span") &&
                lines.length > 1
            ) {
                faults.push(`wrapped: ${words}`);
            }
        }

        // Neighbours that cover each other. The Book bar and the pop-up are over the page
        // on purpose.
        for (const parent of document.body.querySelectorAll("*")) {
            const boxes = [...parent.children]
                .filter(
                    (child) =>
                        !(child instanceof SVGElement) &&
                        child.localName !== "option" &&
                        !["sticky", "fixed"].includes(
                            getComputedStyle(child).position,
                        ),
                )
                .map((child) => ({
                    name: `${child.localName} "${(child.textContent ?? "").slice(0, 20)}"`,
                    box: child.getBoundingClientRect(),
                }));

            boxes.forEach((first, index) => {
                for (const second of boxes.slice(index + 1)) {
                    const across =
                        Math.min(first.box.right, second.box.right) -
                        Math.max(first.box.left, second.box.left);
                    const down =
                        Math.min(first.box.bottom, second.box.bottom) -
                        Math.max(first.box.top, second.box.top);
                    if (across > 1 && down > 1) {
                        faults.push(`overlap: ${first.name}, ${second.name}`);
                    }
                }
            });
        }

        return faults;
    });
}
