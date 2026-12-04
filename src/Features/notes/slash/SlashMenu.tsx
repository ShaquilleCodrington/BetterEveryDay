import { SLASH_COMMANDS } from "./SlashCommands";

// 2026-12-04: the commands that match what was typed after "/". The
// first one is what Enter picks (it's shaded in the menu).
export function matchingSlashCommands(query: string)
{
    return SLASH_COMMANDS.filter((command) =>
        command.command.startsWith(
            query.toLowerCase()
        )
    );
}
import { useSmoothScroll } from "../../../Data/useSmoothScroll";

interface SlashMenuProps
{
    query: string;

    onSelect: (command: string) => void;
}

export default function SlashMenu({
    query,
    onSelect,
}: SlashMenuProps)
{
    const filteredCommands = matchingSlashCommands(query);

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
                    // 2026-12-04: Enter picks the first match while typing.
                    data-enter-choice={query && index === 0 ? "" : undefined}
                    onClick={() =>
                        onSelect(command.command)
                    }
                    style={{
                        width: "100%",

                        padding: "10px",

                        border: "none",
                        // 2026-12-04: the first match is shaded while typing.
                        background: query && index === 0 ? "#3a3a3a" : "transparent",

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