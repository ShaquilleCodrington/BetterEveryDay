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
import FitTitle from "../Components/FitTitle";
import { NotebookTabs, PanelLeft } from "lucide-react";
// 2026-11-30
import ResizeDivider from "../Components/ResizeDivider";
// 2026-11-30
import ViewAsToggle, { type ViewAs } from "../Components/ViewAsToggle";
import { OPEN_PAGE_BROWSER_EVENT } from "../Components/ThumbButton";
import { CLOSE_PAGE_BROWSER_EVENT, reportPanel } from "../Components/panelState";
import DeletePageButton from "../Components/DeletePageButton";
import { useStoredSize } from "../Data/useStoredSize";
// 2026-12-07: the same collapsible divider as Journey pages.
import CollapsibleDivider from "../Components/CollapsibleDivider";
import { useStoredFlag } from "../Data/useStoredFlag";
import { useResearchMobile } from "../Features/research/researchStorage";
// 2026-12-22 (Shaq): clicking anywhere else closes the task list.
import { useClickAway } from "../Components/useClickAway";
// 2026-11-30
import { FileText } from "lucide-react";
// 2026-12-04: the page area layout.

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
    // 2026-12-03
    handleOpenNotebook,
    handleRenameNotebook,

    handleCreatePage,
    handlePageTitleChange,
    handleRenamePage,

    handleUpdateBlock,
    // 2026-11-30
    handleFormatBlock,
    // 2026-12-03
    handleFormatSpans,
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
    handleCreateTaskOnPage,
    // 2026-12-11
    handleNewTaskOnPage,

    handleCreateFolder,
    handleDeleteFolder,
    handleSelectedFolder,
    handleRenameFolder,
    handleAssignNotebookToFolder,
    handleRemoveNotebookFromFolder,
} = useNotesPageFunctions({
    selectedPageId,
});

// 2026-12-22 (Shaq): the "+ Add Task" list closes on a click anywhere else.
const taskPickerRef = useRef<HTMLDivElement>(null);
useClickAway(taskPickerRef, showTaskPicker, () => setShowTaskPicker(false));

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
        // 2026-12-17 (Shaq): a link straight to a page folds the browser.
        setNotebookBrowserCollapsed(true);
    }
}, [location.key]);



// 2026-11-10: local selectedPage (pages.find) removed — provided by useNotesPageFunctions
const [notebookBrowserCollapsed, setNotebookBrowserCollapsed] =
    useState(false);

// 2026-12-16 (Shaq, round 17): opening a page folds this page browser (the
// app's sidebar stays as it was).
// 2026-12-17 (Shaq): only picking a page in the browser folds it (or a link
// straight to a page). Opening a notebook loads its first page but keeps
// the browser open, because the first page is rarely the one you want.
// The round button's middle shortcut opens this browser again.
useEffect(() => {
    const open = () => setNotebookBrowserCollapsed(false);
    // 2026-12-20 (Shaq): and close it.
    const close = () => setNotebookBrowserCollapsed(true);
    window.addEventListener(OPEN_PAGE_BROWSER_EVENT, open);
    window.addEventListener(CLOSE_PAGE_BROWSER_EVENT, close);
    return () => {
        window.removeEventListener(OPEN_PAGE_BROWSER_EVENT, open);
        window.removeEventListener(CLOSE_PAGE_BROWSER_EVENT, close);
        reportPanel("browser", null);
    };
}, []);
// 2026-12-20 (Shaq): the round button says Open or Close browser.
useEffect(() => reportPanel("browser", !notebookBrowserCollapsed), [notebookBrowserCollapsed]);

       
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
// 2026-12-07: the divider collapses the page details and tools,
// remembered on this device, like on Journey pages.
const [toolsCollapsed, toggleTools] = useStoredFlag("layout.notebookToolsCollapsed");
const editorResized =
    showPreview && !isMobile && editorWidth.size !== null;

// 2026-12-16 (Shaq): the preview and the side panels never squeeze each
// other: opening the preview folds the panel away (desktop), closing it
// brings the panel back the way it was.
const panelBeforePreview = useRef<boolean | null>(null);
useEffect(() => {
    if (isMobile) return;
    if (showPreview && panelBeforePreview.current === null) {
        panelBeforePreview.current = notebookBrowserCollapsed;
        setNotebookBrowserCollapsed(true);
    } else if (!showPreview && panelBeforePreview.current !== null) {
        setNotebookBrowserCollapsed(panelBeforePreview.current);
        panelBeforePreview.current = null;
    }
}, [showPreview, isMobile]);


    return (
        // 2026-12-04: the page area fills everything under the toolbar
        // and right of the sidebar, with no gap (Css/notebook-journey.css).
        <div 
            className="page-area"
            style={{
                display: "flex",
                minHeight: 0,
                background: "var(--bg-panel)",
                boxSizing: "border-box",
            }}
        >
            
        {!notebookBrowserCollapsed && (

<>
<div
    ref={notebookBrowserRef}
    style={{
        // 2026-11-30: the resized width, once there is one.
        // 2026-12-03: on desktop the slot now matches the panel's 320px
        // (the panel is measured from the page edge, the slot from inside
        // the page padding). With 22% the panel ran past the divider,
        // leaving a dark strip outside any border, or covering the editor
        // on narrower screens. Mobile keeps 22%.
        flex: `0 0 ${
            notebookBrowserResized
                ? `${notebookBrowserWidth.size}px`
                : isMobile
                    ? notebookBrowserBasis
                    : "320px" // 2026-12-04: the page area now starts at the page edge, like the panel
        }`,
        minWidth: 0,
        overflow: "hidden",
        ...(notebookBrowserResized
            ? { ["--browser-panel-width" as string]: `${notebookBrowserWidth.size}px` }
            : {}),
    }}
>
            
            {/* ================= SIDEBAR ================= */}
            <NotebookBrowser

                folders={folders}
                notebooks={notebooks}
                pages={pages}

                selectedNotebookId={selectedNotebookId}
                // 2026-12-03: a new notebook comes with its first page,
                // and opening a notebook opens a page, so there is
                // always something to write in.
                onCreateNotebook={() => setSelectedPageId(handleCreateNotebook())}
                onSelectedNotebook={(notebookId) => setSelectedPageId(handleOpenNotebook(notebookId))}
                onDeleteNotebook={handleDeleteNotebook}
                onRenameNotebook={handleRenameNotebook}

                onCreatePage={handleCreatePage}
                onSelectedPage={(pageId: string | null) => {
                    setSelectedPageId(pageId);
                    // 2026-12-17 (Shaq): picking a page always folds the browser.
                    if (pageId) setNotebookBrowserCollapsed(true);
                }}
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
                // 2026-12-04: no padding; the note fills the area.
                className="page-area-editor"
                style={{
                    flex: editorResized ? `0 0 ${editorWidth.size}px` : 1,
                    minWidth: 0,
                    minHeight: 0,
                    display: "flex",
                    justifyContent: "center",
                                        overflowY: "auto",
                    overflowX: "hidden",
                }}
            >
                {selectedPage ? (
                    <div className="glass-panel page-area-sheet"
                        style={{
                            // 2026-12-04: fills the area (Css/notebook-journey.css); was 95% wide.
                            maxWidth: "100%",
                            boxSizing: "border-box",
                            padding: "clamp(16px, 4vw, 48px)",
                            display: "flex",
                            flexDirection: "column",
                        }}
                    >

                        {/* TITLE ROW — toggle button on the same line as the title */}
                        {/* 2026-12-03: the row wraps. The title keeps at least
                            14rem (or the full width on a phone), so when space
                            runs out "Viewing as" moves to its own line instead
                            of squeezing the title out of sight. */}
                        <div
                            style={{
                                display: "flex",
                                flexWrap: "wrap",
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
                            {/* 2026-12-09 (Shaq): shrinks to fit, then wraps, never cut off. */}
                            <FitTitle
                                className="fit-title--beside"
                                value={selectedPage?.title ?? ""}
                                onChange={handlePageTitleChange}
                                placeholder="Untitled Page"
                            />

                            {/* 2026-11-30 */}
                            {/* 2026-12-03: right-aligned, also when it wraps. */}
                            <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "8px" }}>
                                <ViewAsToggle value={viewAs} onChange={setViewAs} />
                                {/* 2026-12-16 (Shaq, round 17): delete from the page itself. */}
                                {viewAs === "me" && selectedPage && (
                                    <DeletePageButton title={selectedPage.title} onDelete={() => handleDeletePage(selectedPage.id)} />
                                )}
                            </div>
                        </div>

                        {/* 2026-11-30: page details and tools, hidden when viewing as others. */}
                        {viewAs === "me" && (
                        <>
                        {!toolsCollapsed && (
                        <>
                        {/* META */}
                        <p style={{ color: "#777", marginBottom: "24px" }}>
                            Last edited: Just now
                        </p>

                            
                     <div className="page-actions">
{/* 2026-12-09 (Shaq): three rows, all buttons the same size: Preview & Export first, then the task buttons, then the node buttons (NodeButtons is its own row). */}
<div className="page-actions__row">
                            <Tooltip text="See this page as a document, then save it as a PDF or print it">
                                <button
                                    onClick={() => setPreviewOpen(open => !open)}
                                    aria-pressed={previewOpen}
                                    className={`page-actions__button${previewOpen ? " btn-primary" : ""}`}
                                >
                                    <FileText size={16} aria-hidden="true" />
                                    {previewOpen ? "Close Preview" : "Preview & Export"}
                                </button>
                            </Tooltip>
</div>
<div className="page-actions__row">

                        {/* TASK CREATION */}
                        <Tooltip text="Create a brand new task from scratch">
                            <button
                                // 2026-12-11: the card goes on the page right away; its editor opens on top.
                                onClick={handleNewTaskOnPage}
 className="page-actions__button"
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
                                    handleCreateTaskOnPage(task);
                                    setShowCreateTaskPopup(false);
                                }}
                            />
                        )}

                        {/* TASK PICKER */}
                        <div className="page-actions__picker" ref={taskPickerRef}>
                                <Tooltip text="Drop an existing task into this page">
                                    <button
                                        onClick={() =>
                                            setShowTaskPicker(
                                                !showTaskPicker
                                            )
                                        }
 className="page-actions__button"
                                    >
                                        {/* 2026-12-03: was "+ Add Task Block" */}
                                + Add Task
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

                            </div>
{/* 2026-11-29: NODE BUTTONS */}
                            <NodeButtons
                                userId={selectedPage?.userId ?? null}
                                onAddNode={handleInsertNodeBlock}
                                // 2026-12-03: moved here from the strip at the top of the page.
                                onAddSubnode={handleAddSubnode}
                            />

                        </div>

                        </>
                        )}

                        {/* 2026-12-07: was a plain <hr>; now collapses the tools. */}
                        <CollapsibleDivider
                            label="Page tools"
                            collapsed={toolsCollapsed}
                            onToggle={toggleTools}
                        />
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
                                // 2026-12-03: adding a subnode is on NodeButtons now.
                                onRemoveSubnode={handleRemoveSubnode}
                                // 2026-11-30
                                onFormatBlock={handleFormatBlock}
                                // 2026-12-03: formatting highlighted text
                                onFormatSpans={handleFormatSpans}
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