// ======================================================
// fitButtonText.ts                (added 2026-12-10)
// ------------------------------------------------------
// Shaq: "If the buttons are getting too small, start
// shrinking the words. They should never get too small
// where you can't see."
//
// One rule for every button in the app: when a button's
// words don't fit its width, the words get smaller (down
// to MIN_PX) instead of being cut off. When the button
// gets wider again, they go back to normal.
//
// Started once from main.tsx. It watches every <button>
// on the page, including ones added later. A button can
// opt out with data-no-fit.
// ======================================================

const MIN_PX = 10;
const STEP_PX = 0.5;

const fittedWidth = new WeakMap<HTMLElement, number>();

function overflows(button: HTMLElement): boolean {
    return button.scrollWidth > button.clientWidth + 1;
}

function fit(button: HTMLElement): void {
    if (button.dataset.noFit !== undefined || button.clientWidth === 0) return;
    // Same width as last time: nothing to redo (also stops resize loops).
    const width = button.clientWidth;
    if (Math.abs((fittedWidth.get(button) ?? -1) - width) < 1) return;

    button.style.fontSize = "";
    button.style.letterSpacing = "";
    button.style.paddingInline = "";
    if (!overflows(button)) {
        fittedWidth.set(button, button.clientWidth);
        return;
    }
    // First take out the extra letter spacing and side padding, then shrink.
    button.style.letterSpacing = "0";
    if (overflows(button)) button.style.paddingInline = "6px";
    let size = parseFloat(getComputedStyle(button).fontSize);
    while (overflows(button) && size > MIN_PX) {
        size = Math.max(MIN_PX, size - STEP_PX);
        button.style.fontSize = `${size}px`;
    }
    fittedWidth.set(button, button.clientWidth);
}

let started = false;

export function startFittingButtonText(): void {
    if (started || typeof window === "undefined" || !("ResizeObserver" in window)) return;
    started = true;

    const resize = new ResizeObserver((entries) => {
        for (const entry of entries) fit(entry.target as HTMLElement);
    });

    const watch = (root: ParentNode) => {
        if (root instanceof HTMLButtonElement) resize.observe(root);
        root.querySelectorAll?.("button").forEach((button) => resize.observe(button));
    };

    watch(document);

    // Buttons added later, and buttons whose words change.
    new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            mutation.addedNodes.forEach((node) => {
                if (node instanceof Element) watch(node);
            });
            const button = (mutation.target instanceof Element ? mutation.target : mutation.target.parentElement)?.closest("button");
            if (button instanceof HTMLElement && mutation.type === "characterData") {
                fittedWidth.delete(button);
                fit(button);
            }
        }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
