import { lazy, Suspense, useEffect, useRef, useState } from "react";

import type { Journey } from "../Features/journey/types";
import CreateTaskPopup from "../Components/CreateTaskPopup";
// 2026-11-29
import NodeButtons from "../Components/NodeButtons";
import { useSmoothScroll } from "../Data/useSmoothScroll";
import Tooltip from "../Components/Tooltip";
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
import CollapsibleDivider from "../Components/CollapsibleDivider";
import { useStoredFlag } from "../Data/useStoredFlag";
import { useStoredSize } from "../Data/useStoredSize";
import { useResearchMobile } from "../Features/research/researchStorage";
import
{
    type JourneySession, 
    getSessionsByJourneyId, getActiveSessionForPage,

    startSession, endSession,

    getSessionDuration,

}
from "../Features/journey/Session/journeySession";

import
{
    loadSessions, addSession, updateSession,
}
from "../Features/journey/Storage/sessionStorage";
import { useAuthConnector } from "../Services/firebase/connector";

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

    const [showSessionPopup, setShowSessionPopup] =
    useState(false);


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

    handleCreateTask,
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



function handleStartSession(data:
{
    type:string;
    plannedDuration:number;
    mood:string;
    goal:string;
})
{

    if(!selectedJourneyId)
    {
        return;
    }


    const selectedJourney =
        journeys.find(
            (journey) =>
                journey.journeyId === selectedJourneyId
        );


    if(!selectedJourney)
    {
        return;
    }

 if(!selectedPageId)
    {
        // Defensive fallback — shouldn't happen since the popup can
        // only be triggered from a selected page, but keeps this
        // function safe if that ever changes.
        return;
    }

    const session: JourneySession =
{
    sessionId:
        crypto.randomUUID(),

    journeyId:
        selectedJourneyId,

    pageId:
        selectedPageId,

    status:
        "Planning",


    createdAt:
        new Date().toISOString(),

    startedAt:
        undefined,

    endedAt:
        undefined,

    type:
        data.type,

    plannedDuration:
        data.plannedDuration,

    mood:
        data.mood as any,

    goal:
        data.goal,
};


    const updatedSessions =
        addSession(session);


    setSessions(
        updatedSessions
    );


setShowSessionPopup(false);
}


// START ACTIVE SESSION
function handleActivateSession()
{
    if(!activeSession)
    {
        return;
    }


    const updatedSession =
        startSession(
            activeSession.sessionId
        );


    if(!updatedSession)
    {
        return;
    }


    setSessions(
        loadSessions()
    );


    setActiveSession(
        updatedSession
    );
}



// END SESSION
function handleEndSession()
{
    if(!activeSession)
    {
        return;
    }


    const updatedSession =
        endSession(
            activeSession.sessionId
        );


    if(!updatedSession)
    {
        return;
    }


    setSessions(
        loadSessions()
    );


    setActiveSession(
        updatedSession
    );
}

function handleEditSession(data:
{
    type:string;
    plannedDuration:number;
    mood:string;
    goal:string;
})
{
    if(!activeSession)
    {
        return;
    }

    const updatedSession: JourneySession =
    {
        ...activeSession, 

        type:
            data.type,

        plannedDuration:
            data.plannedDuration,

        mood:
            data.mood as any,

        goal:
            data.goal,
    };

    updateSession(updatedSession);

    setSessions(
        loadSessions()
    );

    setActiveSession(
        updatedSession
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
    // ======================================================
    // RENDER
    // ======================================================

    return (

        <div 
            style={{
                display:"flex",
                minHeight:"0",
                // 2026-12-04: reaches the bottom of the screen, like the
                // side panels (the page's bottom padding is cancelled).
                height: "calc(100% + var(--page-padding))",
                marginBottom: "calc(-1 * var(--page-padding))",
                background: "var(--bg-panel)",
                // 2026-12-03: a border around the page area, matching
                // Notebooks, so the dark background isn't an unframed box.
                border: "1px solid var(--border-panel)",
                borderRadius: "var(--radius-panel)",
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
                            : "calc(320px - var(--page-padding))"
                }`,
                minWidth: 0,
                overflow: "hidden",
                ...(journeyBrowserResized
                    ? { ["--browser-panel-width" as string]: `calc(${journeyBrowserWidth.size}px + var(--page-padding))` }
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
    onSelectedPage={
        setSelectedPageId
    }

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
                style={{
                    flex: editorResized ? `0 0 ${editorWidth.size}px` : 1,
                    minWidth: 0,
                    minHeight: 0,
                    display:"flex",
                    justifyContent:"center",
                    padding:"clamp(12px, 4vw, 40px)",
                    overflowY:"auto",
                    overflowX:"hidden",
                }}
            >
            {  selectedPage  ?
    (
        <div className="glass-panel"
            style={{
                width:"95%",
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
                            <div style={{ marginLeft: "auto" }}>
                                <ViewAsToggle value={viewAs} onChange={setViewAs} />
                            </div>
                                        </div>

                        {/* PAGE TITLE */}
                           
            <input
                type="text"
                value={selectedPage.title}
                onChange={(e)=>
                    handlePageTitleChange(  e.target.value
                    )
                }
                
                  placeholder="Untitled Session"
                style={{
                    width:"100%",
                    boxSizing: "border-box",
                    fontSize:"clamp(1.5rem, 5vw, 2.5rem)",
                    fontWeight:"bold",
                    background:"transparent",
                    border:"none",
                    outline:"none",
                }}
            />

                        {/* 2026-11-30: the session area, collapsible. */}
                        {viewAs === "me" && (
                        <>
                        {!sessionCollapsed && (
                        <>
                        {/* SESSION META */}

                        <div
                            style={{
                                display:"flex",
                                flexWrap: "wrap",
                                gap:"10px",
                                marginTop:"20px",
                            }}
                        >

                            {/* PLAN SESSION */}
                            <Tooltip text="Set up a reason, duration, mood, and goal for this session">
                                <button
                                    onClick={() =>
                                        setShowSessionPopup(true)
                                    }
                                >
                                    Plan Session
                                </button>
                            </Tooltip>

                            <Tooltip text="Adjust the plan before or during the session">
                                <button
                                    onClick={() =>
                                        setShowEditSessionPopup(true)
                                    }
                                    disabled={
                                        !activeSession ||
                                        activeSession.status === "Completed"
                                    }
                                >
                                    Edit Session
                                </button>
                            </Tooltip>

                            {/* START SESSION */}
                            <Tooltip text="Begin the session and start tracking the actual time">
                                <button
                                    onClick={handleActivateSession}
                                    disabled={
                                        !activeSession ||
                                        activeSession.status !== "Planning"
                                    }
                                >
                                    Start Session
                                </button>
                            </Tooltip>


                            {/* END SESSION */}
                            <Tooltip text="Wrap up the session and log the actual time it took">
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


                        {
                            activeSession &&
                            (
                            <div className="glass-panel"
                            style={{
                                marginTop:"20px",
                                padding:"16px",
                            }}
                            >

                            <h3>
                                Session
                            </h3>

                            <p>
                                <strong>Status:</strong>{" "}
                                {activeSession.status}
                            </p>

                            <p>
                                <strong>Type:</strong>{" "}
                                {activeSession.type}
                            </p>

                            <p>
                                <strong>Mood:</strong>{" "}
                                {activeSession.mood}
                            </p>


                            <hr style={{ margin:"20px 0" }}/>


                            <h4>
                                Planning
                            </h4>

                            <p>
                                <strong>Goal:</strong>{" "}
                                {activeSession.goal}
                            </p>

                            <p>
                                <strong>Planned Duration:</strong>{" "}
                                {activeSession.plannedDuration}
                                {" "}
                                minutes
                            </p>


                            <hr style={{ margin:"20px 0" }}/>


                            <h4>
                                Timeline
                            </h4>

                            <p>
                                <strong>Created:</strong>{" "}
                                {
                                    activeSession.createdAt
                                        ? new Date(
                                            activeSession.createdAt
                                        ).toLocaleString()
                                        : "Unknown"
                                }
                            </p>

                            <p>
                                <strong>Started:</strong>{" "}
                                {
                                    activeSession.startedAt
                                        ? new Date(
                                            activeSession.startedAt
                                        ).toLocaleString()
                                        : "Not started"
                                }
                            </p>

                            <p>
                                <strong>Ended:</strong>{" "}
                                {
                                    activeSession.endedAt
                                        ? new Date(
                                            activeSession.endedAt
                                        ).toLocaleString()
                                        : "Not completed"
                                }
                            </p>


                            <hr style={{ margin:"20px 0" }}/>


                            <h4>
                                Results
                            </h4>

                            <p>
                                <strong>Actual Duration:</strong>{" "}
                                {
                                    getSessionDuration(
                                        activeSession
                                    )
                                }
                                {" "}
                                minutes
                            </p>

                            </div>
                            )
                            }
                        </>
                        )}

                        <CollapsibleDivider
                            label="Session"
                            collapsed={sessionCollapsed}
                            onToggle={toggleSession}
                        />
                        </>
                        )}
                                               {
                            showSessionPopup &&
                            (
                                <StartSessionPopup

                                    onClose={() =>
                                        setShowSessionPopup(false)
                                    }

                                    onStart={
                                        handleStartSession
                                    }

                                />
                            )
                        }
                        {
                            showEditSessionPopup && activeSession &&
                            (
                                <StartSessionPopup
                                    mode="edit"

                                    initialData={{
                                        type: activeSession.type,
                                        plannedDuration: activeSession.plannedDuration,
                                        mood: activeSession.mood,
                                        goal: activeSession.goal,
                                    }}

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
                                        handleCreateTask(task);

                                        setShowCreateTaskPopup(false);
                                    }}

                                />
                            )
                        }
                        {/* 2026-11-30: the page tools, collapsible. */}
                        {viewAs === "me" && (
                        <>
                        {!toolsCollapsed && (
                        <div
                            style={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: "10px",
                                alignItems: "flex-start",
                            }}
                        >
                         <Tooltip text="Create a brand new task from scratch">
                            <button
                                onClick={() =>
                                    setShowCreateTaskPopup(true)
                                }
                                    style={{
                                        padding: "10px",
                                        borderRadius: "6px",
                                        cursor: "pointer",
                                        fontWeight: "bold",
                                        width: "fit-content",
                                        flex: "0 0 auto",
            }}

                            >
                                + Create New Task
                            </button>
                        </Tooltip>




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
                                            width: "fit-content",
                                            flex: "0 0 auto",
                                        }}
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

                        {/* 2026-11-29: NODE BUTTONS */}
                        <NodeButtons
                            userId={selectedPage?.userId ?? null}
                            onAddNode={handleInsertNodeBlock}
                            // 2026-12-03: moved here from the strip at the top of the page.
                            onAddSubnode={handleAddSubnode}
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