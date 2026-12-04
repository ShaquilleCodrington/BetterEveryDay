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
// ======================================================

import { useEffect, useRef } from "react";
import Tooltip from "../../../Components/Tooltip";
import SlashMenu from "./SlashMenu";
import "../../../Css/BlockMenu.css";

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

    useEffect(() => {
        if (!open) return;

        function closeOutside(event: PointerEvent) {
            if (!anchor.current?.contains(event.target as Node)) onOpenChange(false);
        }

        function closeOnEscape(event: KeyboardEvent) {
            if (event.key === "Escape") onOpenChange(false);
        }

        document.addEventListener("pointerdown", closeOutside, true);
        document.addEventListener("keydown", closeOnEscape);

        return () => {
            document.removeEventListener("pointerdown", closeOutside, true);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [open, onOpenChange]);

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
                    onSelect={onSelect}
                />
            )}
        </span>
    );
}
