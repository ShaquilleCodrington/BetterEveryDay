import { matchSlashCommands } from "./SlashCommands";
import { useSmoothScroll } from "../../../Data/useSmoothScroll";
import { createPortal } from "react-dom";
import type { RefObject } from "react";
import { useFloating } from "../../../Components/useFloating";

interface SlashMenuProps
{
    query: string;

    // 2026-12-09: the row Enter would pick (arrow keys move it).
    active?: number;

    onSelect: (command: string) => void;

    // 2026-12-22 (Shaq): given the + button's wrapper, the menu is drawn
    // over the whole window next to it, above the + when there's no room
    // under it, so it never runs off the bottom of the screen.
    anchorRef?: RefObject<HTMLElement | null>;
    menuRef?: RefObject<HTMLDivElement | null>;
}

export default function SlashMenu({
    query,
    active = 0,
    onSelect,
    anchorRef,
    menuRef,
}: SlashMenuProps)
{
    const filteredCommands = matchSlashCommands(query);

    const smoothScroll = useSmoothScroll();

    const placed = useFloating(anchorRef ?? { current: null }, menuRef ?? { current: null }, Boolean(anchorRef), "start");

    if (filteredCommands.length === 0)
    {
        return null;
    }

    const menu = (
        <div
            ref={menuRef}
            className={`popover-panel${smoothScroll ? "" : " no-motion"}`}
            style={{
                position: "absolute",
                top: "100%",
                left: 0,

                width: 220,

                backgroundColor: "#252525",
                border: "1px solid #444",
                borderRadius: 8,

                padding: 6,

                zIndex: 1000,
                ...(anchorRef ? placed : {}),
            }}
        >
            {filteredCommands.map((command, index) => (
                <button
                    key={command.id}
                    type="button"
                    role="menuitem"
                    aria-selected={index === active}
                    // Keep the cursor in the block while clicking.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() =>
                        onSelect(command.command)
                    }
                    style={{
                        width: "100%",

                        padding: "10px",

                        border: "none",
                        borderRadius: 6,
                        background: index === active ? "#3a3a3a" : "transparent",

                        color: "white",

                        cursor: "pointer",
                        textAlign: "left",
                    }}
                >
                    {command.label}
                </button>
            ))}
        </div>
    );

    return anchorRef ? createPortal(menu, document.body) : menu;
}
