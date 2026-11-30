import { useNotesPageFunctions } from "../Features/notes/editor/NotesPageFunctions";
// 2026-11-29
import { lazy, Suspense, useEffect, useRef, useState} from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { loadPages } from "../Features/notes/storage/notebookStorage";
import NotebookBrowser from "../Features/notes/browser/NotebookBrowser";
import BlockList from "../Features/notes/editor/BlockList";
import CreateTaskPopup from "../Components/CreateTaskPopup";
// 2026-11-29
import NodeButtons from "../Components/NodeButtons";
import { useSmoothScroll } from "../Data/useSmoothScroll";
import Tooltip from "../Components/Tooltip";
import { NotebookTabs, PanelLeft } from "lucide-react";
// 2026-11-30
import ResizeDivider from "../Components/ResizeDivider";
// 2026-11-30
import ViewAsToggle, { type ViewAs } from "../Components/ViewAsToggle";
import { useStoredSize } from "../Data/useStoredSize";
import { useResearchMobile } from "../Features/research/researchStorage";
// 2026-11-30
import { FileText } from "lucide-react";

// 2026-11-30: document preview and PDF export, loaded when opened.
const DocumentPreviewPane = lazy(() => import("../Features/document/DocumentPreviewPane"));

interface NotesPageProps {
    initialNotebookId?: string;
    initialPageId?: string;
}

export default function NotesPage({
    initialNotebookId: _initialNotebookId,
    initialPageId: _initialPageId,
}: NotesPageProps) 
{
    const [selectedPageId, setSelectedPageId] =
        useState<string | null>(null);

    const [showCreateTaskPopup, setShowCreateTaskPopup] =
        useState(false);

    const smoothScroll = useSmoothScroll();

    const {
    folders,
    notebooks,
    pages,
    blocks,
    tasks,
    // 2026-11-10: selectedPage now comes from the hook (local pages.find removed)
    selectedPage,

    selectedNotebookId,
    focusedBlockId,
    showTaskPicker,
    selectedFolderId,

    setShowTaskPicker,

    handleCreateNotebook,
    handleSelectedNotebook,
    handleRenameNotebook,

    handleCreatePage,
    handlePageTitleChange,
    handleRenamePage,

    handleUpdateBlock,
    // 2026-11-30
    handleFormatBlock,
    handleCreateBlockAfter,
    handleDeleteBlock,
    handleDeletePage,
    handleDeleteNotebook,
    handleConvertBlock,

    handleEditTask,
    handleDeleteTask,

    handleCanvasClick,
    handleInsertTaskBlock,

    // 2026-11-28
    handlePageEditEnd,
    handleTogglePageVisibility,
    // 2026-11-29
    handleAddSubnode,
    handleRemoveSubnode,
    handleInsertNodeBlock,
    handleCreateTask,

    handleCreateFolder,
    handleDeleteFolder,
    handleSelectedFolder,
    handleRenameFolder,
    handleAssignNotebookToFolder,
    handleRemoveNotebookFromFolder,
} = useNotesPageFunctions({
    selectedPageId,
});

// 2026-11-29: /notebook?pageId=... opens that page. location.key changes
// on every visit, so the same link works again.
const [searchParams] = useSearchParams();
const location = useLocation();

useEffect(() => {
    const pageId = searchParams.get("pageId");
    const page = pageId ? loadPages().find((item) => item.id === pageId) : undefined;

    if (page) {
        setSelectedPageId(page.id);
        handleSelectedNotebook(page.notebookId);
    }
}, [location.key]);



// 2026-11-10: local selectedPage (pages.find) removed — provided by useNotesPageFunctions
const [notebookBrowserCollapsed, setNotebookBrowserCollapsed] =
    useState(false);

       
const notebookBrowserBasis = "22%";

// 2026-11-30: drag-to-resize for the Notebooks panel (desktop only).
// Until it is resized, the panel keeps its existing 22% / 320px.
// The panel is positioned from the page container's edge, so its
// width adds the container padding to line up with the divider.
const notebookBrowserRef = useRef<HTMLDivElement>(null);
const notebookBrowserWidth = useStoredSize("layout.notebookBrowserWidth", 220, 640);
const isMobile = useResearchMobile();
const notebookBrowserResized =
    !isMobile && notebookBrowserWidth.size !== null;

// 2026-11-30: the document preview beside the editor. Its divider
// resizes the editor (desktop); on a phone the preview covers it.
const [previewOpen, setPreviewOpen] = useState(false);
const editorRef = useRef<HTMLElement>(null);
const editorWidth = useStoredSize("layout.previewEditorWidth", 320, 1600);
const showPreview = previewOpen && !!selectedPage;

// 2026-11-30: "Others" hides the page details and tools; the text
// stays editable.
const [viewAs, setViewAs] = useState<ViewAs>("me");
const editorResized =
    showPreview && !isMobile && editorWidth.size !== null;


    return (
        <div 
            style={{
                display: "flex",
                height: "100%",
                minHeight: 0,
                background: "var(--bg-panel)",
               
               
            }}
        >
            
        {!notebookBrowserCollapsed && (

<>
<div
    ref={notebookBrowserRef}
    style={{
        // 2026-11-30: the resized width, once there is one.
        flex: `0 0 ${
            notebookBrowserResized
                ? `${notebookBrowserWidth.size}px`
                : notebookBrowserBasis
        }`,
        minWidth: 0,
        overflow: "hidden",
        ...(notebookBrowserResized
            ? { ["--browser-panel-width" as string]: `calc(${notebookBrowserWidth.size}px + var(--page-padding))` }
            : {}),
    }}
>
            
            {/* ================= SIDEBAR ================= */}
            <NotebookBrowser

                folders={folders}
                notebooks={notebooks}
                pages={pages}

                selectedNotebookId={selectedNotebookId}
                onCreateNotebook={handleCreateNotebook}
                onSelectedNotebook={handleSelectedNotebook}
                onDeleteNotebook={handleDeleteNotebook}
                onRenameNotebook={handleRenameNotebook}

                onCreatePage={handleCreatePage}
                onSelectedPage={setSelectedPageId}
                onDeletePage={handleDeletePage}
                onRenamePage={handleRenamePage}
                selectedPageId={selectedPageId}


                // 2026-11-30: a new folder opens on its starter notebook's page.
                onCreateFolder={() =>
                {
                    const created = handleCreateFolder("notebook");
                    setSelectedPageId(created.pageId);
                }}
                selectedFolderId={selectedFolderId}
                onSelectedFolder={handleSelectedFolder}
                onRenameFolder={handleRenameFolder}
                onAssignNotebookToFolder={handleAssignNotebookToFolder}
                onRemoveNotebookFromFolder={handleRemoveNotebookFromFolder}
                onDeleteFolder={handleDeleteFolder}

                collapsed={notebookBrowserCollapsed}
                onCollapseChange={setNotebookBrowserCollapsed}
                />
                
            </div>

            {/* 2026-11-30 */}
            {!isMobile && (
                <ResizeDivider
                    targetRef={notebookBrowserRef}
                    size={notebookBrowserWidth.size}
                    onResize={notebookBrowserWidth.setSize}
                    onResizeEnd={notebookBrowserWidth.saveSize}
                    label="Resize notebooks panel"
                />
            )}
            </>
        )}
            {/* ================= MAIN EDITOR ================= */}
            <main
                // 2026-11-30: resized by the preview's divider.
                ref={editorRef}
                style={{
                    flex: editorResized ? `0 0 ${editorWidth.size}px` : 1,
                    minWidth: 0,
                    minHeight: 0,
                    display: "flex",
                    justifyContent: "center",
                    padding: "clamp(12px, 4vw, 40px)",
                    overflowY: "auto",
                    overflowX: "hidden",
                }}
            >
                {selectedPage ? (
                    <div className="glass-panel"
                        style={{
                            width: "95%",
                            maxWidth: "100%",
                            boxSizing: "border-box",
                            padding: "clamp(16px, 4vw, 48px)",
                            minHeight: 0,
                            display: "flex",
                            flexDirection: "column",
                            alignSelf: "flex-start",
                        }}
                    >

                        {/* TITLE ROW — toggle button on the same line as the title */}
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "12px",
                                marginBottom: "12px",
                            }}
                        >
                            <Tooltip text={notebookBrowserCollapsed ? "Expand Notebooks" : "Collapse Notebooks"}>
                                <button
                                    className="browser-panel-toggle"
                                    onClick={() =>
                                        setNotebookBrowserCollapsed((c) => !c)
                                    }
                                    aria-label="Toggle notebooks panel"
                                    style={{
                                        flexShrink: 0,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        width: "32px",
                                        height: "32px",
                                        padding: 0,
                                        lineHeight: 0,
                                    }}
                                >
                                    {notebookBrowserCollapsed ? (
                                        <NotebookTabs size={18} />
                                    ) : (
                                        <PanelLeft size={18} />
                                    )}
                                </button>
                            </Tooltip>

                            {/* PAGE TITLE */}
                            <input
                                type="text"
                                value={selectedPage?.title ?? ""}
                                onChange={(e) =>
                                    handlePageTitleChange(e.target.value)
                                }
                                placeholder="Untitled Page"
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    boxSizing: "border-box",
                                    fontSize: "clamp(1.5rem, 5vw, 2.5rem)",
                                    fontWeight: "bold",
                                    lineHeight: 1.2,
                                    border: "none",
                                    outline: "none",
                                    background: "transparent",
                                }}
                            />

                            {/* 2026-11-30 */}
                            <ViewAsToggle value={viewAs} onChange={setViewAs} />
                        </div>

                        {/* 2026-11-30: page details and tools, hidden when viewing as others. */}
                        {viewAs === "me" && (
                        <>
                        {/* META */}
                        <p style={{ color: "#777", marginBottom: "24px" }}>
                            Last edited: Just now
                        </p>

                            
                     <div
                            style={{
                                display:"flex",
                                flexWrap: "wrap",
                                gap:"10px",
                                marginTop:"20px",
                            }}
                        >
                        {/* TASK CREATION */}
                        <Tooltip text="Create a brand new task from scratch">
                            <button
                                onClick={() => setShowCreateTaskPopup(true)}
                                style={{ alignSelf: "flex-start" }}
                            >
                                + Create New Task
                            </button>
                        </Tooltip>

                        {showCreateTaskPopup && (
                            <CreateTaskPopup
                                onClose={() =>
                                    setShowCreateTaskPopup(false)
                                }
                                onCreate={(task) => {
                                    handleCreateTask(task);
                                    setShowCreateTaskPopup(false);
                                }}
                            />
                        )}

                        {/* TASK PICKER */}
                        <div
                                style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "flex-start",
                                    width: "min(360px, 100%)",
                                }}
                            >
                                <Tooltip text="Drop an existing task into this page">
                                    <button
                                        onClick={() =>
                                            setShowTaskPicker(
                                                !showTaskPicker
                                            )
                                        }
                                        style={{
                                            alignSelf: "flex-start",
                                        }}
                                    >
                                        + Add Task Block
                                    </button>
                                </Tooltip>


                                {showTaskPicker && (
                                    <div
                                        className={`popover-panel${smoothScroll ? "" : " no-motion"}`}
                                        style={{
                                            width: "100%",
                                            boxSizing: "border-box",

                                            marginTop: "8px",

                                            background: "#1a1a2e",

                                            borderRadius: 8,

                                            padding: 12,

                                            zIndex: 1000,

                                            /*
                                             * The dropdown is now part of
                                             * the page layout instead of
                                             * floating over the screen.
                                             *
                                             * Few tasks = natural height.
                                             * Many tasks = internal scroll.
                                             */
                                            maxHeight: "320px",
                                            overflowY: "auto",
                                            overflowX: "hidden",

                                            boxShadow:
                                                "0 8px 24px rgba(0,0,0,.35)",
                                        }}
                                    >
                                        <h4
                                            style={{
                                                marginTop: 0,
                                                marginBottom: 8,
                                            }}
                                        >
                                            Select Task
                                        </h4>

                                        {tasks.length === 0 ? (
                                            <div
                                                style={{
                                                    padding: "10px 0",
                                                    opacity: 0.7,
                                                }}
                                            >
                                                No tasks available.
                                            </div>
                                        ) : (
                                            tasks.map((task) => (
                                                <div
                                                    key={task.id}
                                                    onClick={() =>
                                                        handleInsertTaskBlock(
                                                            task.id
                                                        )
                                                    }
                                                    style={{
                                                        padding: "10px",
                                                        cursor: "pointer",
                                                        overflowWrap:
                                                            "anywhere",
                                                        borderBottom:
                                                            "1px solid rgba(255,255,255,.15)",
                                                    }}
                                                >
                                                    {task.title}
                                                </div>
                                            ))
                                        )}

                                        <button
                                            onClick={() =>
                                                setShowTaskPicker(false)
                                            }
                                            style={{
                                                marginTop: 12,
                                            }}
                                        >
                                            Close
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* 2026-11-29: NODE BUTTONS */}
                            <NodeButtons
                                userId={selectedPage?.userId ?? null}
                                onAddNode={handleInsertNodeBlock}
                            />

                            {/* 2026-11-30: DOCUMENT PREVIEW */}
                            <Tooltip text="See this page as a document, then save it as a PDF or print it">
                                <button
                                    onClick={() => setPreviewOpen(open => !open)}
                                    aria-pressed={previewOpen}
                                    className={previewOpen ? "btn-primary" : undefined}
                                    style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "6px" }}
                                >
                                    <FileText size={16} aria-hidden="true" />
                                    {previewOpen ? "Close Preview" : "Preview & Export"}
                                </button>
                            </Tooltip>
                        </div>

                        <hr style={{ margin: "40px 0" }} />
                        </>
                        )}

                        {/* BLOCK EDITOR */}
                        <div
                            onClick={handleCanvasClick}
                            style={{
                                flex: 1,
                                width: "100%",
                                minHeight: "clamp(320px, 60vh, 600px)",
                                paddingBottom: "clamp(48px, 8vh, 120px)",
                                cursor: "text",
                            }}
                        >
                            <BlockList
                                page={selectedPage}
                                blocks={blocks}
                                tasks={tasks}
                                onUpdateBlock={handleUpdateBlock}
                                onConvertBlock={handleConvertBlock}
                                onCreateBlockAfter={handleCreateBlockAfter}
                                onDeleteBlock={handleDeleteBlock}
                                onEditTask={handleEditTask}
                                onDeleteTask={handleDeleteTask}
                                focusedBlockId={focusedBlockId}
                                // 2026-11-28
                                onEditEnd={handlePageEditEnd}
                                onToggleVisibility={handleTogglePageVisibility}
                                // 2026-11-29
                                onAddSubnode={handleAddSubnode}
                                onRemoveSubnode={handleRemoveSubnode}
                                // 2026-11-30
                                onFormatBlock={handleFormatBlock}
                                showNodeBar={viewAs === "me"}
                            />
                        </div>
                    </div>
                ) : (
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "center",
                            width: "100%",
                            color: "#777",
                            fontSize: "clamp(1rem, 2.5vw, 1.2rem)",
                        }}
                    >
                        Select or create a page to begin writing.
                    </div>
                )}
            </main>

            {/* 2026-11-30: DOCUMENT PREVIEW */}
            {showPreview && selectedPage && (
                <>
                    {!isMobile && (
                        <ResizeDivider
                            targetRef={editorRef}
                            size={editorWidth.size}
                            onResize={editorWidth.setSize}
                            onResizeEnd={editorWidth.saveSize}
                            label="Resize editor and preview"
                        />
                    )}
                    <Suspense fallback={null}>
                        <DocumentPreviewPane
                            page={selectedPage}
                            notebook={notebooks.find(item => item.id === selectedPage.notebookId)}
                            pages={pages}
                            blocks={blocks}
                            tasks={tasks}
                            wholeLabel="Whole notebook"
                            onClose={() => setPreviewOpen(false)}
                        />
                    </Suspense>
                </>
            )}
        </div>
    );
}