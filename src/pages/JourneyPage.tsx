import { lazy, Suspense, useEffect, useRef, useState } from "react";

import type { Journey } from "../Features/journey/types";
import CreateTaskPopup from "../Components/CreateTaskPopup";
// 2026-11-29
import NodeButtons from "../Components/NodeButtons";
import { useSmoothScroll } from "../Data/useSmoothScroll";
import Tooltip from "../Components/Tooltip";
import FitTitle from "../Components/FitTitle";
import {
    loadJourneys,
    saveJourneys,
} from "../Features/journey/Storage/journeyStorage";

import {
    createJourney,
} from "../Features/journey/Utils/JourneyFactory";

import JourneyBrowser from "../Features/journey/Browser/JourneyBrowser";

// 2026-11-10: saveNotebooks import removed — notebook creation now goes through handleAddNotebook
import { useNotesPageFunctions } from "../Features/notes/editor/NotesPageFunctions";
import BlockList from "../Features/notes/editor/BlockList";
import StartSessionPopup from "../Features/journey/Session/StartSessionPopup";
import JourneyOverview from "../Features/journey/Utils/JourneyOverview";
// 2026-11-29: useLocation added.
import { useLocation, useSearchParams } from "react-router-dom";
import { Road, PanelLeft,
    // 2026-11-30
    FileText,
} from "lucide-react";
// 2026-11-30
import ResizeDivider from "../Components/ResizeDivider";
// 2026-11-30: view as me / others, collapsible sections
import ViewAsToggle, { type ViewAs } from "../Components/ViewAsToggle";
import { OPEN_PAGE_BROWSER_EVENT } from "../Components/ThumbButton";
import { CLOSE_PAGE_BROWSER_EVENT, reportPanel } from "../Components/panelState";
import DeletePageButton from "../Components/DeletePageButton";
import CollapsibleDivider from "../Components/CollapsibleDivider";
import { useStoredFlag } from "../Data/useStoredFlag";
import { useStoredSize } from "../Data/useStoredSize";
import { useResearchMobile } from "../Features/research/researchStorage";
// 2026-12-22 (Shaq): clicking anywhere else closes the task list.
import { useClickAway } from "../Components/useClickAway";
import
{
    type JourneySession, 
    getSessionsByJourneyId, getActiveSessionForPage,

    startSession, endSession,
    // 2026-12-04
    stopSession, isSessionRunning,
    getPartMilliseconds, DEFAULT_SESSION_MINUTES,
    ordinalWord,
    mergePageSessions,

    getSessionDuration,

}
from "../Features/journey/Session/journeySession";

import
{
    loadSessions, addSession, updateSession,
}
from "../Features/journey/Storage/sessionStorage";
import { useAuthConnector } from "../Services/firebase/connector";
// 2026-12-04: the journey's purpose fills a new session's goal.
import { getPlanByJourneyId } from "../Features/journey/Plan/journeyPlan";
// 2026-12-04: the session panel's layout.
// 2026-12-04: the page area layout.

// 2026-11-30: document preview and PDF export, loaded when opened.
const DocumentPreviewPane = lazy(() => import("../Features/document/DocumentPreviewPane"));

export default function JourneyPage()
{

    // ======================================================
    // STATE
    // ======================================================
     
    const currentUser = useAuthConnector();
    const smoothScroll = useSmoothScroll();

    const [journeys, setJourneys] =
        useState<Journey[]>([]);



    const [selectedJourneyId, setSelectedJourneyId] =
        useState<string | null>(null);

    const [selectedPageId, setSelectedPageId] =
        useState<string | null>(null);

        
    const [showCreateTaskPopup, setShowCreateTaskPopup] =
        useState(false);

    // 2026-12-04: showSessionPopup (Plan Session) removed; the page's
    // session starts from a preset and Edit Session changes it.


    const [sessions, setSessions] =
        useState<JourneySession[]>([]);


    const [activeSession, setActiveSession] =
        useState<JourneySession | null>(null);

    const [showEditSessionPopup, setShowEditSessionPopup] =
    useState(false);

    const [searchParams] = useSearchParams();

    const {
    folders,
    notebooks,
    pages,
    blocks,
    tasks,
    // 2026-11-10: selectedPage now comes from the Notebook hook (local pages.find removed)
    selectedPage,

    focusedBlockId,
    showTaskPicker,
    setShowTaskPicker,

    handlePageTitleChange,
    handleUpdateBlock,
    // 2026-11-30
    handleFormatBlock,
    // 2026-12-03
    handleFormatSpans,
    handleConvertBlock,
    handleCreateBlockAfter,
    handleDeleteBlock,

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
    handleCreatePage,
    handleDeletePage,
    handleRenamePage,

    // 2026-11-10: Notebook-owned behavior; Journey wraps/uses these below.
    // 2026-12-03: handleAddNotebook replaced by handleAddNotebookWithPage.
    handleAddNotebookWithPage,
    handleRenameNotebook: renameNotebook,
    handleDeleteNotebook: deleteNotebook,


    handleCreateFolder,
    handleDeleteFolder,
    handleSelectedFolder,
    handleRenameFolder,
    handleAssignNotebookToFolder,
    handleRemoveNotebookFromFolder,
    selectedFolderId,
    // 2026-11-10: reloadData removed from destructure (no longer used here)

} = useNotesPageFunctions({
    selectedPageId,
});

// 2026-12-22 (Shaq): the "+ Add Task" list closes on a click anywhere else.
const taskPickerRef = useRef<HTMLDivElement>(null);
useClickAway(taskPickerRef, showTaskPicker, () => setShowTaskPicker(false));

    // ======================================================
    // LOAD DATA
    // ======================================================

    useEffect(() =>
    {
        setJourneys(
            loadJourneys()
        );
    setSessions(
        loadSessions()
    );
    
     const journeyIdFromUrl =
        searchParams.get("journeyId");

    if (journeyIdFromUrl)
    {
        setSelectedJourneyId(journeyIdFromUrl);
    }
    
    }, []);


    // ======================================================
    // CREATE JOURNEY
    // ======================================================

    // 2026-11-30: optional folderId — the "+ New Journey" button
    // inside a folder files the new journey's notebook there.
    function handleCreateJourney(folderId?: string)
    {
        const userId = currentUser?.uid ?? null;

        const {
            journey,
            notebook: createdNotebook,
        } =
            createJourney(userId);

        const notebook = folderId
            ? { ...createdNotebook, folderId }
            : createdNotebook;



        const updatedJourneys =
        [
            ...journeys,
            journey,
        ];



        saveJourneys(
            updatedJourneys
        );

        setJourneys(
            updatedJourneys
        );

        // 2026-11-10: notebook added through the Notebook implementation
        // (replaces manual notebooks array + saveNotebooks + reloadData)
        // 2026-12-03: added with its first session page, which opens
        // right away so the user can start working.
        const pageId = handleAddNotebookWithPage(notebook);



        setSelectedJourneyId(
            journey.journeyId
        );

        setSelectedPageId(pageId);
    }

    // ======================================================
    // CREATE FOLDER
    // ======================================================

    // 2026-11-30: the folder is made with a starter Journey (which
    // hosts its own notebook) by the Notebook hook. Journey reloads
    // its list and opens the starter journey's first page.
    function handleCreateFolderWithStarter()
    {
        const created = handleCreateFolder("journey");

        setJourneys(loadJourneys());
        setSelectedJourneyId(created.journeyId);
        setSelectedPageId(created.pageId);
    }





    // ======================================================
    // SELECT JOURNEY
    // ======================================================

    // 2026-12-03: selecting a Journey shows its overview (stats and
    // plan). A page opens when you pick one in the list.
    function handleSelectJourney(
        journeyId:string
    )
    {
        setSelectedJourneyId(
            journeyId
        );


        setSelectedPageId(
            null
        );
    }





    // 2026-11-10: handleSelectPage removed — the selectedPageId effect below
    // (ACTIVE SESSION) already sets activeSession.

    // ======================================================
    // SESSION
    // ======================================================



// 2026-12-04: Plan Session removed. A page's session starts from this
// preset: the journey's name (or its folder's), 45 minutes, and the
// journey's purpose as the goal. Nothing is saved until the session is
// edited or started.
function getSessionPreset()
{
    const folderTitle =
        folders.find(
            (folder) =>
                folder.id === selectedNotebook?.folderId
        )?.title;

    const name =
        selectedNotebook?.title?.trim() ||
        folderTitle?.trim() ||
        "Session";

    return {
        type: name,
        plannedDuration: DEFAULT_SESSION_MINUTES,
        mood: "Focused" as const,
        goal: selectedJourneyId
            ? getPlanByJourneyId(selectedJourneyId)?.purpose ?? ""
            : "",
    };
}

// 2026-12-04: saves the preset as this page's session (status Planning),
// with any edits. Same record shape as before.
function createPageSession(
    data: { type: string; plannedDuration: number }
): JourneySession | null
{
    if (!selectedJourneyId || !selectedPageId)
    {
        return null;
    }

    const session: JourneySession =
    {
        ...getSessionPreset(),
        ...data,
        sessionId: crypto.randomUUID(),
        journeyId: selectedJourneyId,
        pageId: selectedPageId,
        status: "Planning",
        createdAt: new Date().toISOString(),
        startedAt: undefined,
        endedAt: undefined,
        parts: [],
    };

    addSession(session);

    return session;
}

// 2026-12-04: Start Session / Stop Session N. Starting saves the preset
// first if needed; stopping keeps the session open for the next start.
function handleStartStopSession()
{
    if (activeSession && isSessionRunning(activeSession))
    {
        stopSession(activeSession.sessionId);
    }
    else
    {
        const session =
            activeSession ??
            createPageSession(getSessionPreset());

        if (!session)
        {
            return;
        }

        startSession(session.sessionId);
    }

    setSessions(loadSessions());
}


// END SESSION
// 2026-12-04: ends the page's session (a running part is stopped
// first) and logs the end time and total. The journey isn't touched.
// Starting again carries on the same session (the next part is added).
function handleEndSession()
{
    if(!activeSession)
    {
        return;
    }

    endSession(activeSession.sessionId);

    setSessions(
        loadSessions()
    );
}

// 2026-12-04: edits the shown session, or the preset (which saves it
// as the page's session).
function handleEditSession(data:
{
    type:string;
    plannedDuration:number;
})
{
    if(!activeSession)
    {
        createPageSession(data);
    }
    else
    {
        updateSession({
            ...activeSession,
            type: data.type,
            plannedDuration: data.plannedDuration,
        });
    }

    setSessions(
        loadSessions()
    );

    setShowEditSessionPopup(false);
}

// ======================================================
// PAGE FROM A LINK
// ======================================================

// 2026-11-29: /journey?journeyId=...&pageId=... opens that page.
// location.key changes on every visit, so the same link works again.
const location = useLocation();

useEffect(() =>
{
    const journeyId = searchParams.get("journeyId");
    const pageId = searchParams.get("pageId");

    if (journeyId && pageId)
    {
        setSelectedJourneyId(journeyId);
        setSelectedPageId(pageId);
        setJourneyBrowserCollapsed(true);
    }
}, [location.key]);

// ======================================================
// ACTIVE SESSION
// ======================================================

useEffect(() =>
{
    if (!selectedPageId)
    {
        setActiveSession(null);
        return;
    }

    // 2026-12-04: one session per page: older ones are folded into it
    // first (pages saved before sessions carried on).
    if (mergePageSessions(selectedPageId))
    {
        setSessions(loadSessions());
        return;
    }

    const session =
        getActiveSessionForPage(
            selectedPageId
        );

    setActiveSession(
        session
    );

}, [
    selectedPageId,
    sessions,
]);



    // ======================================================
    // DELETE NOTEBOOK
    // ======================================================

    function handleDeleteNotebook(
        notebookId:string
    )
    {

          const deletedJourney =
        journeys.find(
            (journey) =>
                journey.notebookId === notebookId
        );

        // 2026-11-10: Notebook removal handled by the Notebook implementation
        // (previously duplicated here: filter + saveNotebooks + reloadData).
        deleteNotebook(notebookId);

        // Journey-specific: drop the owning Journey record.
        const updatedJourneys =
            journeys.filter(
                (journey)=>
                    journey.notebookId !== notebookId
            );

        saveJourneys(updatedJourneys);

        setJourneys(updatedJourneys
        );



    if(
        deletedJourney &&
        deletedJourney.journeyId === selectedJourneyId
    )
    {
        setSelectedJourneyId(null);
        setSelectedPageId(null);
    }
}




    // ======================================================
    // RENAME NOTEBOOK
    // ======================================================

    function handleRenameNotebook(
        notebookId:string,
        title:string
    )
    {
        // 2026-11-10: Notebook rename handled by the Notebook implementation
        // (previously duplicated here: map + saveNotebooks + reloadData).
        renameNotebook(notebookId, title);

        const updatedAt =
            new Date().toISOString();

    // 2026-08-22: Propagate Notebook mutation to its owning Journey.
    const updatedJourneys =
        journeys.map(
            (journey) =>
            {
                if(
                    journey.notebookId !== notebookId
                )
                {
                    return journey;
                }

                return {
                    ...journey,
                    updatedAt,
                };
            }
        );

    // 2026-08-22: Persist Journey mutation after its Notebook changed.
    saveJourneys(updatedJourneys);

    // 2026-08-22: Keep Journey state synchronized with the propagated Notebook mutation.
    setJourneys(updatedJourneys);
}


    // ======================================================
    // SELECTED PAGE, JOURNEY, NOTEBOOK
    // ======================================================
    // 2026-11-10: local selectedPage (pages.find) removed — provided by the Notebook hook

        const selectedJourney =
    journeys.find(
        (journey) =>
            journey.journeyId === selectedJourneyId
    );


const selectedNotebook =
    notebooks.find(
        (notebook) =>
            notebook.id === selectedJourney?.notebookId
    );


const journeySessions =
    selectedJourney
        ?
        getSessionsByJourneyId(
            selectedJourney.journeyId
        )
        :
        [];
        
        
const [journeyBrowserCollapsed, setJourneyBrowserCollapsed] =
    useState(false);

// 2026-12-16 (Shaq, round 17): opening a page folds this page browser (the
// app's sidebar stays as it was). Arriving on a plain visit leaves it open
// so you can pick; a link to a page, or picking one, folds it.
// 2026-12-17 (Shaq): only picking a page (or a link straight to one) folds
// it; making or opening a journey keeps the browser open.
// The round button's middle shortcut opens this browser again.
useEffect(() => {
    const open = () => setJourneyBrowserCollapsed(false);
    // 2026-12-20 (Shaq): and close it.
    const close = () => setJourneyBrowserCollapsed(true);
    window.addEventListener(OPEN_PAGE_BROWSER_EVENT, open);
    window.addEventListener(CLOSE_PAGE_BROWSER_EVENT, close);
    return () => {
        window.removeEventListener(OPEN_PAGE_BROWSER_EVENT, open);
        window.removeEventListener(CLOSE_PAGE_BROWSER_EVENT, close);
        reportPanel("browser", null);
    };
}, []);
// 2026-12-20 (Shaq): the round button says Open or Close browser.
useEffect(() => reportPanel("browser", !journeyBrowserCollapsed), [journeyBrowserCollapsed]);


const journeyBrowserBasis = "22%";

// 2026-11-30: drag-to-resize for the Journeys panel (desktop only).
// Until it is resized, the panel keeps its existing 22% / 320px.
// The panel is positioned from the page container's edge, so its
// width adds the container padding to line up with the divider.
const journeyBrowserRef = useRef<HTMLDivElement>(null);
const journeyBrowserWidth = useStoredSize("layout.journeyBrowserWidth", 220, 640);
const isMobile = useResearchMobile();
const journeyBrowserResized =
    !isMobile && journeyBrowserWidth.size !== null;

// 2026-11-30: the document preview beside the editor. Its divider
// resizes the editor (desktop); on a phone the preview covers it.
const [previewOpen, setPreviewOpen] = useState(false);
const editorRef = useRef<HTMLElement>(null);
const editorWidth = useStoredSize("layout.previewEditorWidth", 320, 1600);
const showPreview = previewOpen && !!selectedPage;

// 2026-11-30: "Others" hides the session area, page tools and node
// bar; the text stays editable. The two dividers collapse the
// session area and the page tools, remembered on this device.
const [viewAs, setViewAs] = useState<ViewAs>("me");
const [sessionCollapsed, toggleSession] = useStoredFlag("layout.journeySessionCollapsed");
const [toolsCollapsed, toggleTools] = useStoredFlag("layout.journeyToolsCollapsed");
const editorResized =
    showPreview && !isMobile && editorWidth.size !== null;

// 2026-12-16 (Shaq): the preview and the side panels never squeeze each
// other: opening the preview folds the panel away (desktop), closing it
// brings the panel back the way it was.
const panelBeforePreview = useRef<boolean | null>(null);
useEffect(() => {
    if (isMobile) return;
    if (showPreview && panelBeforePreview.current === null) {
        panelBeforePreview.current = journeyBrowserCollapsed;
        setJourneyBrowserCollapsed(true);
    } else if (!showPreview && panelBeforePreview.current !== null) {
        setJourneyBrowserCollapsed(panelBeforePreview.current);
        panelBeforePreview.current = null;
    }
}, [showPreview, isMobile]);
    // ======================================================
    // RENDER
    // ======================================================

    return (

        // 2026-12-04: the page area fills everything under the toolbar
        // and right of the sidebar, with no gap (Css/notebook-journey.css).
        <div 
            className="page-area"
            style={{
                display:"flex",
                minHeight:"0",
                background: "var(--bg-panel)",
                boxSizing: "border-box",
            }}
        >

    {!journeyBrowserCollapsed && (
        <>
        <div
            ref={journeyBrowserRef}
            style={{
                // 2026-11-30: the resized width, once there is one.
                // 2026-12-03: on desktop the slot now matches the panel's
                // 320px, so the panel ends exactly at the divider (it ran
                // past it with 22%). Mobile keeps 22%.
                flex: `0 0 ${
                    journeyBrowserResized
                        ? `${journeyBrowserWidth.size}px`
                        : isMobile
                            ? journeyBrowserBasis
                            : "320px" // 2026-12-04: the page area now starts at the page edge, like the panel
                }`,
                minWidth: 0,
                overflow: "hidden",
                ...(journeyBrowserResized
                    ? { ["--browser-panel-width" as string]: `${journeyBrowserWidth.size}px` }
                    : {}),
            }}
        >

         <JourneyBrowser

    folders={folders}
    journeys={journeys}
    notebooks={notebooks}
    pages={pages}

    selectedJourneyId={selectedJourneyId}
    selectedFolderId={selectedFolderId}
    selectedPageId={selectedPageId}


    // 2026-11-30: wrapped so the click event isn't passed as a folderId.
    onCreateJourney={
        () => handleCreateJourney()
    }

    // 2026-11-30
    onCreateJourneyInFolder={
        handleCreateJourney
    }

    onSelectedJourney={
        handleSelectJourney
    }


    onSelectedFolder={
        handleSelectedFolder
    }
    onRemoveNotebookFromFolder={handleRemoveNotebookFromFolder}

    // 2026-11-30
    onCreateFolder={
        handleCreateFolderWithStarter
    }

    onDeleteFolder={
        handleDeleteFolder
    }

    onRenameFolder={
        handleRenameFolder
    }


    // 2026-11-10: was handleSelectPage
    // 2026-12-04: on a phone the Journeys panel covers the page, so it
    // closes once a page is picked.
    onSelectedPage={(pageId: string | null) =>
    {
        setSelectedPageId(pageId);

        // 2026-12-17 (Shaq): picking a page always folds the browser
        // (was phones only).
        if (pageId)
        {
            setJourneyBrowserCollapsed(true);
        }
    }}

    onCreatePage={
        handleCreatePage
    }

    onDeletePage={
        handleDeletePage
    }

    onRenamePage={
        handleRenamePage
    }


    onDeleteNotebook={
        handleDeleteNotebook
    }

    onRenameNotebook={
        handleRenameNotebook
    }
    onAssignNotebookToFolder={ handleAssignNotebookToFolder}

    collapsed={journeyBrowserCollapsed}
    onCollapseChange={setJourneyBrowserCollapsed}

/>
</div >

    {/* 2026-11-30 */}
    {!isMobile && (
        <ResizeDivider
            targetRef={journeyBrowserRef}
            size={journeyBrowserWidth.size}
            onResize={journeyBrowserWidth.setSize}
            onResizeEnd={journeyBrowserWidth.saveSize}
            label="Resize journeys panel"
        />
    )}
    </>
)}


            <main 
                // 2026-11-30: resized by the preview's divider.
                ref={editorRef}
                // 2026-12-04: no padding; the note fills the area.
                className="page-area-editor"
                style={{
                    flex: editorResized ? `0 0 ${editorWidth.size}px` : 1,
                    minWidth: 0,
                    minHeight: 0,
                    display:"flex",
                    justifyContent:"center",
                                        overflowY:"auto",
                    overflowX:"hidden",
                }}
            >
            {  selectedPage  ?
    (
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
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "12px",
                            }}
                        > 
                        <Tooltip text={journeyBrowserCollapsed ? "Expand Journeys" : "Collapse Journeys"}>
                                <button
                                    className="browser-panel-toggle"
                                    onClick={() =>
                                        setJourneyBrowserCollapsed((c) => !c)
                                    }
                                    aria-label="Toggle journeys panel"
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
                                    {journeyBrowserCollapsed ? (
                                        <Road size={18} />
                                    ) : (
                                        <PanelLeft size={18} />
                                    )}
                                </button>
                            </Tooltip>

                            {/* 2026-11-30 */}
                            <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "8px" }}>
                                <ViewAsToggle value={viewAs} onChange={setViewAs} />
                                {/* 2026-12-16 (Shaq, round 17): delete from the page itself. */}
                                {viewAs === "me" && selectedPage && (
                                    <DeletePageButton title={selectedPage.title} onDelete={() => handleDeletePage(selectedPage.id)} />
                                )}
                            </div>
                                        </div>

                        {/* PAGE TITLE */}
                           
            {/* 2026-12-09 (Shaq): shrinks to fit, then wraps, never cut off. */}
            <FitTitle
                value={selectedPage.title}
                onChange={handlePageTitleChange}
                placeholder="Untitled Session"
            />

                        {/* 2026-11-30: the session area, collapsible. */}
                        {viewAs === "me" && (
                        <>
                        {!sessionCollapsed && (
                        <>
                        {/* 2026-12-04: the session panel. It always shows
                            what the next session will be (the preset, or
                            the page's open session), with the buttons
                            under it and the log of times at the bottom.
                            Plan Session was removed. */}
                        {(() => {
                            const shown = activeSession ?? getSessionPreset();
                            const running =
                                !!activeSession && isSessionRunning(activeSession);
                            const partCount = activeSession?.parts?.length ?? 0;

                            return (
                        <div className="journey-session">
                            {/* 2026-12-04: one panel: the session and its log (name,
                                status, planned duration, each start and stop, end,
                                total time). The separate log card under the buttons
                                repeated the same things. */}
                            {(() => {
                                const status = running
                                    ? `${ordinalWord(partCount)} session running`
                                    : activeSession?.status === "Active"
                                        ? "Stopped"
                                        : activeSession?.status === "Completed"
                                            ? "Ended"
                                            : "Ready to start";

                                return activeSession ? (
                                    <SessionLog
                                        session={activeSession}
                                        status={status}
                                        className="glass-panel journey-session__card journey-session__entry"
                                    />
                                ) : (
                                    <div className="glass-panel journey-session__card journey-session__entry">
                                        <div className="journey-session__entry-title">
                                            <strong>{shown.type}</strong>
                                        </div>
                                        <ul>
                                            <li>
                                                <span>Status</span>
                                                <span>{status}</span>
                                            </li>
                                            <li>
                                                <span>Planned duration</span>
                                                <span>{shown.plannedDuration} min</span>
                                            </li>
                                        </ul>
                                    </div>
                                );
                            })()}

                            <div className="journey-session__buttons">
                                <Tooltip text="Change the name and duration">
                                    <button
                                        onClick={() =>
                                            setShowEditSessionPopup(true)
                                        }
                                    >
                                        Edit Session
                                    </button>
                                </Tooltip>

                                {/* START / STOP SESSION */}
                                <Tooltip text={running
                                    ? "Stop this part and log its time"
                                    : "Start tracking the time"}>
                                    <button
                                        className={running ? "btn-primary" : undefined}
                                        onClick={handleStartStopSession}
                                    >
                                        {/* 2026-12-04: Start Session, then Start Second
                                            Session, Start Third Session, ... (after End
                                            too: it carries on the same session). */}
                                        {running
                                            ? partCount === 1
                                                ? "Stop Session"
                                                : `Stop ${ordinalWord(partCount)} Session`
                                            : partCount === 0
                                                ? "Start Session"
                                                : `Start ${ordinalWord(partCount + 1)} Session`}
                                    </button>
                                </Tooltip>

                                {/* END SESSION */}
                                <Tooltip text="Finish this session and log the total time. The journey keeps going.">
                                    <button
                                        onClick={handleEndSession}
                                        disabled={
                                            !activeSession ||
                                            activeSession.status !== "Active"
                                        }
                                    >
                                        End Session
                                    </button>
                                </Tooltip>
                            </div>


                        </div>
                            );
                        })()}
                        </>
                        )}

                        <CollapsibleDivider
                            label="Session"
                            collapsed={sessionCollapsed}
                            onToggle={toggleSession}
                        />
                        </>
                        )}
                        {/* 2026-12-04: edits the shown session or the preset. */}
                        {
                            showEditSessionPopup &&
                            (
                                <StartSessionPopup
                                    initialData={
                                        activeSession ?? getSessionPreset()
                                    }

                                    onClose={() =>
                                        setShowEditSessionPopup(false)
                                    }

                                    onStart={
                                        handleEditSession
                                    }
                                />
                            )
                        }


                        {/* TASK CREATION */}

                       
                        {
                            showCreateTaskPopup &&
                            (
                                <CreateTaskPopup

                                    onClose={() =>
                                        setShowCreateTaskPopup(false)
                                    }

                                    onCreate={(task) =>
                                    {
                                        handleCreateTaskOnPage(task);

                                        setShowCreateTaskPopup(false);
                                    }}

                                />
                            )
                        }
                        {/* 2026-11-30: the page tools, collapsible. */}
                        {viewAs === "me" && (
                        <>
                        {!toolsCollapsed && (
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

                         <Tooltip text="Create a brand new task from scratch">
                            <button
                                // 2026-12-11: the card goes on the page right away; its editor opens on top.
                                onClick={handleNewTaskOnPage}
 className="page-actions__button"

                            >
                                + Create New Task
                            </button>
                        </Tooltip>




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
                                        boxShadow:
                                            "0 8px 24px rgba(0,0,0,.35)",
                                        maxHeight: "320px",
                                        display: "flex",
                                        flexDirection: "column",
                                        overflow: "hidden",
                                    }}
                                >
                                    <h4
                                        style={{
                                            margin: 0,
                                            padding: "12px 12px 8px 12px",
                                            flexShrink: 0,
                                        }}
                                    >
                                        Select Task
                                    </h4>

                                    {/* Only this inner list scrolls; header and
                                        footer stay pinned. `minHeight: 0` is
                                        required here — without it a flex child
                                        won't shrink below its content size, and
                                        overflow/scroll silently stops working. */}
                                    <div
                                        style={{
                                            overflowY: "auto",
                                            overflowX: "hidden",
                                            padding: "0 12px",
                                            flex: "1 1 auto",
                                            minHeight: 0,
                                        }}
                                    >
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
                                                        handleInsertTaskBlock(task.id)
                                                    }
                                                    style={{
                                                        padding: "10px",
                                                        cursor: "pointer",
                                                        overflowWrap: "anywhere",
                                                        borderBottom:
                                                            "1px solid rgba(255,255,255,.15)",
                                                    }}
                                                >
                                                    {task.title}
                                                </div>
                                            ))
                                        )}
                                    </div>

                                    <div
                                        style={{
                                            padding: "8px 12px 12px 12px",
                                            flexShrink: 0,
                                        }}
                                    >
                                        <button
                                            onClick={() => setShowTaskPicker(false)}
                                        >
                                            Close
                                        </button>
                                    </div>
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
                        )}

            {/* 2026-11-30: was a plain <hr>; now collapses the tools. */}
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
    )

    :
selectedJourneyId
?
(
    <JourneyOverview

        journey={
            selectedJourney ?? null
        }

        notebookTitle={
            selectedNotebook?.title ?? ""
        }

        sessions={
            journeySessions
        }

    />
)
:
(
    <div
        style={{
            display:"flex",
            justifyContent:"center",
            alignItems:"center",
            width:"100%",
            color:"#777",
            fontSize:"clamp(1rem, 2.5vw, 1.2rem)",
        }}
    >
        Select or create a journey.
    </div>
)
}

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
                            wholeLabel="Whole journey"
                            onClose={() => setPreviewOpen(false)}
                        />
                    </Suspense>
                </>
            )}


        </div>

    );

}


// 2026-12-04: one session's log: created, each part's start and stop
// and length, ended, planned and actual duration.
function formatPartLength(milliseconds: number)
{
    const minutes = Math.floor(milliseconds / 60000);
    const seconds = Math.floor((milliseconds % 60000) / 1000);

    return minutes > 0 ? `${minutes} min ${seconds} s` : `${seconds} s`;
}

// 2026-12-04: "Dec 4".
function formatDay(iso: string)
{
    return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatTime(iso: string)
{
    return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// 2026-12-04: status and className: the same log shown as the page's
// session panel (above the buttons).
function SessionLog({ session, status, className = "journey-session__entry" }: {
    session: JourneySession;
    status?: string;
    className?: string;
})
{
    const parts = session.parts ?? [];

    return (
        <div className={className}>
            <div className="journey-session__entry-title">
                <strong>{session.type}</strong>
                <span>{new Date(session.createdAt).toLocaleDateString()}</span>
            </div>

            <ul>
                {status && (
                    <li>
                        <span>Status</span>
                        <span>{status}</span>
                    </li>
                )}

                <li>
                    <span>Created</span>
                    <span>{formatTime(session.createdAt)}</span>
                </li>

                {parts.map((part, index) => (
                    <li key={part.startedAt}>
                        <span>{ordinalWord(index + 1)} session</span>
                        {/* 2026-12-04: each with its date (they can be days apart). */}
                        <span>
                            {formatDay(part.startedAt)}, {formatTime(part.startedAt)} –{" "}
                            {part.endedAt ? formatTime(part.endedAt) : "running"}
                            {" · "}
                            {formatPartLength(getPartMilliseconds(part))}
                        </span>
                    </li>
                ))}

                {/* Sessions saved before parts existed. */}
                {parts.length === 0 && session.startedAt && (
                    <li>
                        <span>Started</span>
                        <span>{formatTime(session.startedAt)}</span>
                    </li>
                )}

                {session.endedAt && (
                    <li>
                        <span>Ended</span>
                        <span>{formatTime(session.endedAt)}</span>
                    </li>
                )}

                <li>
                    <span>Planned duration</span>
                    <span>{session.plannedDuration} min</span>
                </li>

                <li>
                    <span>Actual duration</span>
                    <span>
                        {parts.length > 0
                            ? formatPartLength(
                                  parts
                                      .filter((part) => part.endedAt)
                                      .reduce((sum, part) => sum + getPartMilliseconds(part), 0)
                              )
                            : `${getSessionDuration(session)} min`}
                    </span>
                </li>
            </ul>
        </div>
    );
}
