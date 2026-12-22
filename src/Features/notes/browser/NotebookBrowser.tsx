// ======================================================
// NotebookBrowser.tsx
// ------------------------------------------------------
// Displays the notebooks available to the user.
//
// Responsible only for rendering the notebook browser
// and notifying the parent component about user actions.
// ======================================================

import type { NotebookFolder, Notebook, Page } from "../types";
import { NotebookTabs, PanelLeft } from "lucide-react";
import { useConfirmDelete } from "../../../Components/ConfirmDialog";
import { deletePageMessage } from "../../../Components/DeletePageButton";
import Tooltip from "../../../Components/Tooltip";
import SortControl, { BROWSER_SORT_DEFAULT, browserSortFields } from "../../../Components/SortControl";
import type { SortDirection } from "../../../Components/SortControl";
import { useEffect, useRef, useState } from "react";
// 2026-11-10: shared notebook browser state (rename / add-existing / page lookup)
import {
    useNotebookBrowserState,
    getNotebookPages,
} from "./useNotebookBrowserState";
import { lastPageIn, readOpenedTimes, stampOpened } from "./recentPages";

interface NotebookBrowserProps
{
    notebooks: Notebook[];
    folders: NotebookFolder[];
    pages: Page[];

    selectedFolderId: string | null;
    selectedNotebookId: string | null;
    selectedPageId: string | null;

    onCreateNotebook: () => void;
    onSelectedNotebook: (notebookId: string) => void; 
    onDeleteNotebook: ( notebookId: string ) => void;
    onRenameNotebook: (  notebookId: string, title: string ) => void;

    onCreatePage: (notebookId: string) => void;
    onSelectedPage: (pageId: string) => void;
    onDeletePage: (  pageId: string ) => void;
    onRenamePage: (pageId: string, title: string) => void;

    onCreateFolder: () => void;
    onDeleteFolder: (folderId: string) => void;
    onSelectedFolder: (folderId: string | null) => void;
    onRenameFolder: (folderId: string, title: string) => void;
    onAssignNotebookToFolder: (notebookId: string, folderId: string) => void;
    onRemoveNotebookFromFolder: (notebookId: string) => void;
    
    onCollapseChange: (collapsed: boolean) => void;
    collapsed: boolean;
}



// 2026-12-16 (Shaq): when each notebook was last opened, on this device.
// 2026-12-22: opening any page stamps its notebook too (recentPages.ts),
// so this is read fresh whenever the open notebook or page changes.
function useNotebookOpenedTimes(selectedId: string | null | undefined, pageId: string | null | undefined): Record<string, string> {
    const [times, setTimes] = useState<Record<string, string>>(readOpenedTimes);
    useEffect(() => {
        if (selectedId) stampOpened(selectedId);
        setTimes(readOpenedTimes());
    }, [selectedId, pageId]);
    return times;
}

export default function NotebookBrowser(
{
    notebooks,
    pages,
    folders,


    selectedNotebookId,
    onCreateNotebook,
    onSelectedNotebook,
    onDeleteNotebook,
    onRenameNotebook,


    selectedPageId,
    onCreatePage,
    onSelectedPage,
    onDeletePage,
    onRenamePage,
    
    onCreateFolder,
    onDeleteFolder,
    selectedFolderId,
    onSelectedFolder,
    onRenameFolder,
    onAssignNotebookToFolder,
    onRemoveNotebookFromFolder,

    onCollapseChange,
    collapsed
}: NotebookBrowserProps)

{
// 2026-11-10: rename + add-existing state and handlers moved to useNotebookBrowserState
// (previously ~13 useState calls and 9 functions defined here)
const {
    editingFolderId,
    editingFolderTitle,
    setEditingFolderTitle,
    startEditingFolder,
    commitFolderRename,

    editingNotebookId,
    editingTitle,
    setEditingTitle,
    startEditingNotebook,
    commitNotebookRename,

    editingPageId,
    editingPageTitle,
    setEditingPageTitle,
    startEditingPage,
    commitPageRename,

    showAddExistingPopup,
    setShowAddExistingPopup,
    handleAddExistingNotebook,

    handleRenameButtonClick,
} = useNotebookBrowserState({
    notebooks,
    folders,
    pages,

    selectedFolderId,
    selectedNotebookId,
    selectedPageId,

    onRenameNotebook,
    onRenamePage,
    onRenameFolder,
    onAssignNotebookToFolder,
});

const { requestDelete, confirmDialog } = useConfirmDelete();

// 2026-12-09 (Shaq): notebooks get the same Sort as journeys.
// 2026-12-16 (Shaq): by default the notebooks you opened last come first,
// so what you use most stays at the top. Sort still changes it.
// 2026-12-22 (Shaq): the same sort choices as Journeys (SortControl.tsx).
const [sortField, setSortField] = useState(BROWSER_SORT_DEFAULT.field);
const [sortDirection, setSortDirection] = useState<SortDirection>(BROWSER_SORT_DEFAULT.direction);
const sortFieldOptions = browserSortFields("Page Count");
const openedAt = useNotebookOpenedTimes(selectedNotebookId, selectedPageId);
const sortedNotebooks = [...notebooks].sort((a, b) => {
    const order = sortField === "title"
        ? (a.title || "").localeCompare(b.title || "")
        : sortField === "activity"
            ? (a.updatedAt || "").localeCompare(b.updatedAt || "")
            : sortField === "count"
                ? a.pageIds.length - b.pageIds.length
            : sortField === "opened"
                ? (openedAt[a.id] || a.updatedAt || "").localeCompare(openedAt[b.id] || b.updatedAt || "")
                : (a.createdAt || "").localeCompare(b.createdAt || "");
    return sortDirection === "asc" ? order : -order;
});

// 2026-12-22 (Shaq): "Recently opened" at the top of the browser: the
// notebooks you opened last, wherever they're filed, newest first. The one
// you're in is open with the page you're on marked, so you can carry on.
const RECENT_COUNT = 5;
const recentNotebooks = [...notebooks]
    .filter((n) => openedAt[n.id])
    .sort((a, b) => (openedAt[b.id] || "").localeCompare(openedAt[a.id] || ""))
    .slice(0, RECENT_COUNT);
const recentIds = new Set(recentNotebooks.map((n) => n.id));
const showRecent = recentNotebooks.length > 0 && notebooks.length > 1;

// Opening the browser shows the page you're on.
const bodyRef = useRef<HTMLDivElement | null>(null);
useEffect(() => {
    if (collapsed) return;
    const current = bodyRef.current?.querySelector(".browser-page--current");
    if (current) current.scrollIntoView({ block: "nearest" });
}, [collapsed, selectedPageId]);

const looseNotebooks = sortedNotebooks.filter(
                    (notebook) => !notebook.folderId
                );

    {/* Displays one notebook in the sidebar.
            Handles notebook selection.
            Handles notebook rename.
            Handles notebook deletion.
            Shows pages when selected.*/}
    // 2026-12-22: showPages false = only the row (it's open in "Recently
    // opened" above, so it isn't listed open twice).
    function renderNotebookRow(notebook: Notebook, showPages = true)
    {
        const isSelected = selectedNotebookId === notebook.id;
        const lastPage = !isSelected && showPages ? pages.find((p) => p.id === lastPageIn(notebook.id) && p.notebookId === notebook.id) : undefined;

        // 2026-11-10: page lookup via shared getNotebookPages
        const notebookPages = getNotebookPages(pages, notebook.id);

        return (
            <div
                key={notebook.id}
                 className ="journey-browser-journey"
            >
                {/* ================= Notebook Row ================= */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                    }}
                >
                    <button className="browser-row__main"
                        onClick={() => onSelectedNotebook(notebook.id)}
                        onDoubleClick={() => startEditingNotebook(notebook)}
                        style={{
                            flex: 1,
                            textAlign: "left",
                            cursor: "pointer",
                            padding: "8px 10px",
                            borderRadius: "6px",
                            fontWeight: isSelected ? "bold" : "normal",
                            backgroundColor: isSelected
                                ? "rgba(20, 12, 55, 0.38)"
                                : "transparent",
                        }}
                    >
                        {editingNotebookId === notebook.id ? (
                            <input
                                autoFocus
                                onClick={(e) => e.stopPropagation()}
                                value={editingTitle}
                                onChange={(e) =>
                                    setEditingTitle(e.target.value)
                                }
                                onBlur={() => commitNotebookRename(notebook.id)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter")
                                    {
                                        commitNotebookRename(notebook.id);
                                    }
                                }}
                                style={{
                                    width: "100%",
                                    border: "none",
                                    outline: "none",
                                    background: "transparent",
                                    color: "inherit",
                                    font: "inherit",
                                }}
                            />
                        ) : (
                            <>
                                {notebook.title}
                                {/* 2026-12-22 (Shaq): where you left off in it. */}
                                {lastPage && <span className="browser-row__last">{lastPage.title || "Untitled page"}</span>}
                            </>
                        )}
                    </button>


                          {/* Remove From Folder */}
                    {notebook.folderId && (

                        <button className="browser-row__x browser-row__x--remove" aria-label="Remove from folder"
                            onClick={() =>
                                onRemoveNotebookFromFolder(notebook.id)
                            }
                            style={{
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                opacity: 0.6,
                                fontSize: "0.8rem",
                            }}
                            title="Remove from folder"
                        >
                            ↩
                        </button>
                    )}

                    <Tooltip text="Delete this notebook and everything in it">
                        <button className="browser-row__x"
                            onClick={() =>
                                requestDelete(
                                    `Delete "${notebook.title || "Untitled Notebook"}" and all of its pages? They go to the Trash (Settings > Deleted) for 30 days, where you can put them back.`,
                                    () => onDeleteNotebook(notebook.id)
                                )
                            }
                            style={{
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                opacity: 0.5,
                            }}
                        >
                            X
                        </button>
                    </Tooltip>
                </div>

                {/* ================= Pages ================= */}
                {isSelected && showPages && (
                    <>
                        {notebookPages.length > 0 && (
                            <div
                                style={{
                                    marginTop: "12px",
                                    marginLeft: "18px",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "6px",
                                }}
                            >
                                {notebookPages.map((page) => {
                                    const isPageSelected =
                                        selectedPageId === page.id;

                                    return (
                                        <div
                                            key={page.id}
                                            style={{
                                                display: "flex",
                                                justifyContent:
                                                    "space-between",
                                                alignItems: "center",
                                                gap: "8px",
                                            }}
                                        >
                                            <button
                                                className={`browser-page${isPageSelected ? " browser-page--current" : ""}`}
                                                aria-current={isPageSelected ? "page" : undefined}
                                                onClick={() =>
                                                    onSelectedPage(page.id)
                                                }
                                                onDoubleClick={() =>
                                                    startEditingPage(page)
                                                }
                                                style={{
                                                    flex: 1,
                                                    textAlign: "left",
                                                    cursor: "pointer",
                                                    padding: "6px 8px",
                                                    borderRadius: "4px",
                                                    fontWeight: isPageSelected
                                                        ? "bold"
                                                        : "normal",
                                                }}
                                            >
                                                {editingPageId === page.id ? (
                                                    <input
                                                        autoFocus
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                        value={editingPageTitle}
                                                        onChange={(e) =>
                                                            setEditingPageTitle(
                                                                e.target.value
                                                            )
                                                        }
                                                        onBlur={commitPageRename}
                                                        onKeyDown={(e) => {
                                                            if (e.key === "Enter")
                                                            {
                                                                commitPageRename();
                                                            }
                                                        }}
                                                        style={{
                                                            width: "100%",
                                                            border: "none",
                                                            outline: "none",
                                                            background:
                                                                "transparent",
                                                            color: "inherit",
                                                            font: "inherit",
                                                        }}
                                                    />
                                                ) : (
                                                    page.title
                                                )}
                                            </button>

                                            <Tooltip text="Delete this page">
                                                <button
                                                    onClick={() =>
                                                        requestDelete(
                                                            deletePageMessage(page.title),
                                                            () => onDeletePage(page.id)
                                                        )
                                                    }
                                                    style={{
                                                        border: "none",
                                                        background:
                                                            "transparent",
                                                        cursor: "pointer",
                                                        opacity: 0.5,
                                                    }}
                                                >
                                                    X
                                                </button>
                                            </Tooltip>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <Tooltip text="Add a blank page to this notebook">
                            <button
                                onClick={() => onCreatePage(notebook.id)}
                                style={{
                                    marginTop: "10px",
                                    marginLeft: "10px",
                                    padding: "6px 10px",
                                    cursor: "pointer",
                                }}
                            >
                                + New Page
                            </button>
                        </Tooltip>
                    </>
                )}
            </div>
        );
    }


    return (
        <>
        {confirmDialog}
        <aside className={`browser-panel${collapsed ? " browser-panel--collapsed" : ""}`}>
            <div className="browser-panel-header">
                <Tooltip text={collapsed ? "Expand Notebooks" : "Collapse Notebooks"}>
                    <button
                        className="browser-panel-toggle"
                       onClick={() => onCollapseChange(!collapsed)}
                        aria-label="Toggle notebooks panel"
                    >
                        {collapsed ? <NotebookTabs size={18} /> : <PanelLeft size={18} />}
                    </button>
                </Tooltip>
                {!collapsed && <span className="browser-panel-label">Notebooks</span>}
            </div>

            {!collapsed && (
            <div className="browser-panel-body" ref={bodyRef}>
            
            <div className="browser-actions">
                
                <Tooltip text="Group notebooks together under a folder">
                    <button className="browser-actions__button" onClick={onCreateFolder}>
                        + New Folder
                    </button>
                </Tooltip>

                <Tooltip text="Start a new notebook for a separate set of pages">
                    <button className="browser-actions__button" onClick={onCreateNotebook}>
                        + New Notebook
                    </button>
                </Tooltip>

                {/* 2026-12-09 (Shaq): Rename and Sort share the second line. */}
                <Tooltip text="Rename whatever's currently selected on the left">
                    <button
                        className="browser-actions__button"
                        onClick={handleRenameButtonClick}
                    >
                        Rename
                    </button>
                </Tooltip>
                <SortControl
                    fields={sortFieldOptions}
                    currentField={sortField}
                    currentDirection={sortDirection}
                    onChange={(field, direction) => {
                        setSortField(field);
                        setSortDirection(direction);
                    }}
                />
            </div>

            {folders.length === 0 && notebooks.length === 0 && (
                <div
                    style={{
                        marginTop: "20px",
                        opacity: 0.7,
                        fontSize: "0.9rem",
                    }}
                >
                    No notebooks yet. Create your first notebook.
                </div>
            )}

            {/* ================= Recently opened (2026-12-22) ================= */}
            {showRecent && (
                <div className="browser-recent">
                    <div className="browser-section-label">Recently opened</div>
                    {recentNotebooks.map((notebook) => renderNotebookRow(notebook))}
                    <div className="browser-section-label">All notebooks</div>
                </div>
            )}

            {/* ================= Folders ================= */}
            {/* CHANGED: folders always show at root now, and expand in
                place — same interaction model as a notebook expanding
                to show its pages. */}

            {folders.map((folder) => {
                const isFolderSelected = selectedFolderId === folder.id;

                const notebooksInFolder = sortedNotebooks.filter(
                    (notebook) => notebook.folderId === folder.id
                );

                return (
                    <div
                        key={folder.id}
                        style={{ marginBottom: "18px" }}
                    >
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "8px",
                            }}
                        >
                            <button className="browser-row__main browser-row__main--folder"
                                onClick={() => onSelectedFolder(folder.id)}
                                onDoubleClick={() => startEditingFolder(folder)}
                                style={{
                                    flex: 1,
                                    textAlign: "left",
                                    padding: "8px 10px",
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                    fontWeight: isFolderSelected
                                        ? "bold"
                                        : "normal",
                                    // 2026-12-10 (Shaq): folders get the same glassy
                                    // fill as in Journey (it was forced clear here).
                                    backgroundColor: isFolderSelected
                                        ? "rgba(20, 12, 55, 0.38)"
                                        : undefined,
                                }}
                            >
                                {editingFolderId === folder.id ? (
                                    <input
                                        autoFocus
                                        onClick={(e) => e.stopPropagation()}
                                        value={editingFolderTitle}
                                        onChange={(e) =>
                                            setEditingFolderTitle(e.target.value)
                                        }
                                        onBlur={commitFolderRename}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter")
                                            {
                                                commitFolderRename();
                                            }
                                        }}
                                        style={{
                                            width: "100%",
                                            border: "none",
                                            outline: "none",
                                            background: "transparent",
                                            color: "inherit",
                                            font: "inherit",
                                        }}
                                    />
                                ) : (
                                    <>📁 {folder.title}</>
                                )}
                            </button>

                            <Tooltip text="Delete this folder (notebooks inside stay, just unfiled)">
                                <button className="browser-row__x"
                                    onClick={() =>
                                        requestDelete(
                                            `Delete "${folder.title || "Untitled Folder"}"? Notebooks inside it will become loose, not deleted.`,
                                            () => onDeleteFolder(folder.id)
                                        )
                                    }
                                    style={{
                                        border: "none",
                                        background: "transparent",
                                        cursor: "pointer",
                                        opacity: 0.5,
                                    }}
                                >
                                    X
                                </button>
                            </Tooltip>
                        </div>

                        {/* ================= Folder Contents ================= */}
                        {isFolderSelected && (
                            <div className="browser-folder-contents"
                                style={{
                                    marginTop: "12px",
                                    marginLeft: "18px",
                                }}
                            >
                                {/* 2026-11-30: New Notebook sits beside Add Existing
                                    Notebook. It uses the same create handler as the
                                    top button, which files it into the open folder. */}
                                <div
                                    style={{
                                        display: "flex",
                                        gap: "8px",
                                        flexWrap: "wrap",
                                        marginBottom: "12px",
                                    }}
                                >
                                    <Tooltip text="Start a new notebook inside this folder">
                                        <button
                                            onClick={onCreateNotebook}
                                            style={{
                                                padding: "6px 10px",
                                                cursor: "pointer",
                                            }}
                                        >
                                            + New Notebook
                                        </button>
                                    </Tooltip>

                                    <Tooltip text="Move one of your unfiled notebooks into this folder">
                                        <button
                                            onClick={() => setShowAddExistingPopup(true)}
                                            style={{
                                                padding: "6px 10px",
                                                cursor: "pointer",
                                            }}
                                        >
                                            + Add Existing Notebook
                                        </button>
                                    </Tooltip>
                                </div>

                                {showAddExistingPopup && (
                                    <div
                                        style={{
                                            position: "relative",
                                            width: "100%",
                                            background: "#1a1a2e",
                                            borderRadius: 8,
                                            padding: 12,
                                            marginBottom: "12px",
                                            zIndex: 1000,
                                        }}
                                    >
                                        <h4>Add Existing Notebook</h4>

                                        {looseNotebooks.length === 0 && (
                                            <div
                                                style={{
                                                    opacity: 0.6,
                                                    fontSize: "0.85rem",
                                                    padding: "8px 0",
                                                }}
                                            >
                                                No loose notebooks to add.
                                            </div>
                                        )}

                                        {looseNotebooks.map((notebook) => (
                                            <div
                                                key={notebook.id}
                                                onClick={() =>
                                                    handleAddExistingNotebook(
                                                        notebook.id
                                                    )
                                                }
                                                style={{
                                                    padding: "10px",
                                                    cursor: "pointer",
                                                    borderBottom:
                                                        "1px solid rgba(255,255,255,.15)",
                                                }}
                                            >
                                                {notebook.title}
                                            </div>
                                        ))}

                                        <button
                                            onClick={() =>
                                                setShowAddExistingPopup(false)
                                            }
                                        >
                                            Close
                                        </button>
                                    </div>
                                )}

                                {notebooksInFolder.length === 0 && (
                                    <div
                                        style={{
                                            opacity: 0.6,
                                            fontSize: "0.85rem",
                                        }}
                                    >
                                        No notebooks in this folder yet.
                                    </div>
                                )}

                                {notebooksInFolder.map((notebook) =>
                                    renderNotebookRow(notebook, !(showRecent && recentIds.has(notebook.id)))
                                )}
                            </div>
                        )}
                    </div>
                );
            })}

            {/* ================= Loose Notebooks ================= */}
            {/* Always shown at root, same as before. */}

            {looseNotebooks.map((notebook) => renderNotebookRow(notebook, !(showRecent && recentIds.has(notebook.id))))}
        
        </div>
            )}
        </aside>
        </>
    );
}