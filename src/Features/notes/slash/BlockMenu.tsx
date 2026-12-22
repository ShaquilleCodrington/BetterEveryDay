// ======================================================
// BlockMenu.tsx                (added 2026-12-04)
// ------------------------------------------------------
// A block's + button and its block-type menu, shared by
// every block (they each had their own copy).
//
// - The menu always opens right under the + button (the
//   button's wrapper is position: relative). Before, it
//   opened under whatever container was nearest, so on a
//   tall block or a phone it could open far down the page,
//   out of sight.
// - Tapping or clicking anywhere else, or Escape, closes
//   it. Before, nothing closed it but choosing a type, so
//   open menus piled up and covered other buttons.
// - The + button opens and closes it.
//
// Typing "/" in a block still opens it too (the block
// passes `open` and `query`).
//
// 2026-12-09 (Shaq): while it is open, Enter turns the
// block you are in into the highlighted type, so "/task"
// then Enter makes a task without touching the mouse.
// Up and down arrows move the highlight.
// ======================================================

import { useEffect, useRef, useState } from "react";
import Tooltip from "../../../Components/Tooltip";
import SlashMenu from "./SlashMenu";
import { matchSlashCommands } from "./SlashCommands";

interface BlockMenuProps {
    open: boolean;
    query?: string;
    onOpenChange: (open: boolean) => void;
    onSelect: (command: string) => void;
    // The + button's class (most blocks use "block-action").
    buttonClassName?: string;
}

export default function BlockMenu({
    open,
    query = "",
    onOpenChange,
    onSelect,
    buttonClassName,
}: BlockMenuProps) {
    const anchor = useRef<HTMLSpanElement>(null);
    // 2026-12-22 (Shaq): the menu is drawn over the window (SlashMenu).
    const menuRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(0);
    const [shownFor, setShownFor] = useState(query);

    // A new search starts back at the top row.
    if (shownFor !== query) {
        setShownFor(query);
        setActive(0);
    }

    const matches = matchSlashCommands(query);

    useEffect(() => {
        if (!open) return;

        function closeOutside(event: PointerEvent) {
            const target = event.target as Node;
            if (!anchor.current?.contains(target) && !menuRef.current?.contains(target)) onOpenChange(false);
        }

        // Runs before the editor sees the key (capture), so Enter
        // picks a type here instead of starting a new line.
        function handleKeys(event: KeyboardEvent) {
            if (event.key === "Escape") {
                onOpenChange(false);
                return;
            }

            if (matches.length === 0 || event.isComposing) return;
            // A focused button (like +) keeps its own Enter.
            if ((event.target as HTMLElement | null)?.tagName === "BUTTON") return;

            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                event.stopPropagation();
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActive((row) => (row + step + matches.length) % matches.length);
            } else if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.stopPropagation();
                onSelect(matches[Math.min(active, matches.length - 1)].command);
            }
        }

        document.addEventListener("pointerdown", closeOutside, true);
        document.addEventListener("keydown", handleKeys, true);

        return () => {
            document.removeEventListener("pointerdown", closeOutside, true);
            document.removeEventListener("keydown", handleKeys, true);
        };
    }, [open, onOpenChange, onSelect, matches, active]);

    return (
        <span ref={anchor} className="block-menu-anchor">
            <Tooltip text="Insert or convert this into a different block type" side="right">
                <button
                    type="button"
                    className={buttonClassName}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    onClick={() => onOpenChange(!open)}
                >
                    +
                </button>
            </Tooltip>

            {open && (
                <SlashMenu
                    query={query}
                    active={active}
                    onSelect={onSelect}
                    anchorRef={anchor}
                    menuRef={menuRef}
                />
            )}
        </span>
    );
}
