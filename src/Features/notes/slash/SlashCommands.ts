import type { BlockType } from "../types";

export interface SlashCommand
{
    id: BlockType;
    command: string;
    label: string;
}

export const SLASH_COMMANDS: SlashCommand[] =
[
    {
        id: "divider",
        command: "divider",
        label: "Divider",
    },
    {
        id: "list",
        command: "list",
        label: "List",
    },
    {
        id: "heading",
        command: "heading",
        label: "Heading",
    },
    {
        id: "text",
        command: "text",
        label: "Text",
    },
    {
        id: "checklist",
        command: "checklist",
        label: "Checklist",
    },
    // 2026-12-07: a new blank task, shown as a task card.
    {
        id: "task",
        command: "task",
        label: "Task",
    },
    // 2026-12-19 (Shaq): a comment with your name on it.
    {
        id: "comment",
        command: "comment",
        label: "Comment",
    },
];


// 2026-12-09: the commands that match what was typed after "/".
// Shared by the menu and its Enter key so both pick the same list.
export function matchSlashCommands(query: string): SlashCommand[]
{
    const typed = query.toLowerCase();

    return SLASH_COMMANDS.filter((command) =>
        command.command.startsWith(typed)
    );
}
