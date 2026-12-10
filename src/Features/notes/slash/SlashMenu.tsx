import { matchSlashCommands } from "./SlashCommands";
import { useSmoothScroll } from "../../../Data/useSmoothScroll";

interface SlashMenuProps
{
    query: string;

    // 2026-12-09: the row Enter would pick (arrow keys move it).
    active?: number;

    onSelect: (command: string) => void;
}

export default function SlashMenu({
    query,
    active = 0,
    onSelect,
}: SlashMenuProps)
{
    const filteredCommands = matchSlashCommands(query);

    const smoothScroll = useSmoothScroll();

    if (filteredCommands.length === 0)
    {
        return null;
    }

    return (
        <div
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
}