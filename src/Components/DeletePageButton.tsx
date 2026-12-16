// 2026-12-16 (Shaq, round 17): the X at the top right of a page. It asks
// the same question as the X beside the page in the sidebar.
import { X } from "lucide-react";
import Tooltip from "./Tooltip";
import { useConfirmDelete } from "./ConfirmDialog";

export function deletePageMessage(title: string): string {
    return `Delete "${title || "Untitled Page"}"? It goes to the Trash (Settings > Deleted) for 30 days, where you can put it back.`;
}

export default function DeletePageButton({ title, onDelete }: { title: string; onDelete: () => void }) {
    const { requestDelete, confirmDialog } = useConfirmDelete();
    return (
        <>
            <Tooltip text="Delete this page">
                <button
                    type="button"
                    className="page-delete-x"
                    aria-label="Delete this page"
                    onClick={() => requestDelete(deletePageMessage(title), onDelete)}
                >
                    <X size={16} aria-hidden="true" />
                </button>
            </Tooltip>
            {confirmDialog}
        </>
    );
}
