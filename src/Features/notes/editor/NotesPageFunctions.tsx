import { SHARED_NOTEBOOKS_CHANGED } from "../../business/sharedNotebookSync";
import { useState, useEffect } from "react";
// 2026-12-04: checklist items, for changing a block's type.
import type { ChecklistItem } from "../../../Components/Checklist";
import { joinWithSpans, splitLinesWithSpans } from "./richTextModel";
import type { NotebookFolder, Notebook, Page, Block, BlockType,
    // 2026-11-30
    BlockFormat,
    // 2026-12-03
    FormatSpan,
} from "../types";
// 2026-12-03: moves formatted parts with the text as it is edited.
import { shiftSpans } from "../utils/blockFormat";
import type { Task } from "../../../Data/tasks";
import {
    getSessionsByPageId,
} from "../../journey/Session/journeySession";
import {
    loadNotebooks,  saveNotebooks,    loadPages,
    savePages,  loadBlocks,  saveBlocks,
    loadNotebookFolders, saveNotebookFolders,
} from "../storage/notebookStorage";
// 2026-11-28
import {
    loadNodePages, loadMentions, syncPageMentions,
    publishPageFromEditor, unpublishPage,
    // 2026-11-29
    addSubnode,
    deleteLink,
} from "../storage/knowledgeStorage";
import { autoSync } from "../../../Services/Snapshot/syncManager";
// 2026-12-19 (Shaq): who wrote a comment block.
import { commentAuthor } from "../blocks/CommentBlock";
import { putPageInTrash } from "../../../Data/trash";
import { nodeIdsOnPages } from "../utils/knowledgeRules";

import { loadTasks, saveTasks, TASKS_CHANGED_EVENT } from "../../../Data/taskStorage";

import {
    createNotebook,  createPage,
    // 2026-11-29
    createEmptyBlock,
} from "../utils/NotesFactory";

import { deleteSession } from "../../journey/Storage/sessionStorage";
// 2026-11-30: used for the starter Journey in a new folder.
import { createJourney } from "../../journey/Utils/JourneyFactory";
import { addJourney } from "../../journey/Storage/journeyStorage";
import { useAuthConnector } from "../../../Services/firebase/connector";
// 2026-12-03: the browser's page order, used to open a notebook's first page.
import { getNotebookPages } from "../browser/useNotebookBrowserState";
import { lastPageIn, rememberPage } from "../browser/recentPages";
import {
    loadCurrentSnapshot,
    saveCurrentSnapshot,
    updateBlockSnapshot,
    createSnapshot,
} from "../../../Services/Snapshot/snapshot";

export function useNotesPageFunctions({
    selectedPageId,
}: {
    selectedPageId: string | null;
}){


    // ==================================================
    // State
    // ==================================================
    
    const  currentUser  = useAuthConnector();
    const [notebooks, setNotebooks] = useState<Notebook[]>([]);
    const [pages, setPages] = useState<Page[]>([]);
    const [blocks, setBlocks] = useState<Block[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);

    const [selectedNotebookId, setSelectedNotebookId] =
        useState<string | null>(null);
 
    const [focusedBlockId, setFocusedBlockId] =
        useState<string | null>(null);

    const [showTaskPicker, setShowTaskPicker] =
        useState(false);

      const [folders, setFolders] =
    useState<NotebookFolder[]>(loadNotebookFolders());

    const [selectedFolderId, setSelectedFolderId] =
        useState<string | null>(null);

    // const selectedFolder =
    //     folders.find(
    //         (folder) =>
    //             folder.id === selectedFolderId
    //     );

    // const folderNotebooks =
    //         notebooks.filter(
    //             (notebook) =>
    //                 notebook.folderId === selectedFolderId
    //         );


    // ==================================================
    // Effects
    // ==================================================

    useEffect(() =>
    {
        setNotebooks(loadNotebooks());
        setPages(loadPages());
        setBlocks(loadBlocks());
        setTasks(loadTasks());
    }, []);

    // 2026-12-21 (Shaq): a shared notebook matched up with the team's copy
    // (sharedNotebookSync.ts): show what came in, and never write an old
    // copy back over it.
    useEffect(() =>
    {
        const reload = () =>
        {
            setNotebooks(loadNotebooks());
            setPages(loadPages());
            setBlocks(loadBlocks());
        };
        window.addEventListener(SHARED_NOTEBOOKS_CHANGED, reload);
        return () => window.removeEventListener(SHARED_NOTEBOOKS_CHANGED, reload);
    }, []);

    // 2026-12-12: a page stays open in its tab while tasks change on
    // other pages or come in from sync. Follow every save, so this
    // page never holds (or writes back) an old copy of a task.
    useEffect(() =>
    {
        const reload = () => setTasks(loadTasks());

        window.addEventListener(TASKS_CHANGED_EVENT, reload);

        return () => window.removeEventListener(TASKS_CHANGED_EVENT, reload);
    }, []);

    // ==================================================
    // Derived State
    // ==================================================

    const selectedPage =
        pages.find(
            (page) =>
                page.id === selectedPageId
        );

    // 2026-12-22 (Shaq): remember the page you're on in each notebook.
    useEffect(() =>
    {
        if (selectedPage?.notebookId) rememberPage(selectedPage.notebookId, selectedPage.id);
    }, [selectedPage?.id, selectedPage?.notebookId]);


        function reloadData()
{
    setNotebooks(loadNotebooks());
    setPages(loadPages());
    setBlocks(loadBlocks());
    setTasks(loadTasks());
}


   
    // ==================================================
    // Folder Actions
    // ==================================================
   
    // 2026-11-30: a new folder now opens right away with starter
    // content and one page. From Notebooks the starter is a Notebook;
    // from Journeys it is a Journey (a Journey record that hosts its
    // own notebook), so no extra plain notebook is made.
    // Everything is built first and saved once, so the separate
    // add/create handlers (which read the same state) can't
    // overwrite each other. Returns what was made so the page
    // can open the starter page.
    function handleCreateFolder(
        starter: "notebook" | "journey" = "notebook"
    )
        {
            
             const now = new Date().toISOString();
             const userId = currentUser?.uid ?? null;

            const newFolder: NotebookFolder =
            {
                id: crypto.randomUUID(),
                title: "Untitled Folder",
                userId,

                createdAt: now,
                updatedAt: now,
            };

            const updatedFolders =
            [
                ...folders,
                newFolder,
            ];

            setFolders(updatedFolders);
            saveNotebookFolders(updatedFolders);

            // 2026-11-30: the starter's notebook. For a Journey it is
            // the notebook the Journey record points at.
            const journeyStarter =
                starter === "journey" ? createJourney(userId) : null;

            const starterNotebook =
                journeyStarter?.notebook ?? createNotebook(undefined, userId);

            const start = createPage(starterNotebook.id, userId);

            const updatedNotebooks = [
                ...notebooks,
                {
                    ...starterNotebook,
                    folderId: newFolder.id,
                    pageIds: [start.page.id],
                },
            ];

            const updatedPages = [
                ...pages,
                start.page,
            ];

            const updatedBlocks = [
                ...blocks,
                ...start.blocks,
            ];

            setNotebooks(updatedNotebooks);
            saveNotebooks(updatedNotebooks);

            setPages(updatedPages);
            savePages(updatedPages);

            setBlocks(updatedBlocks);
            saveBlocks(updatedBlocks);

            if (journeyStarter)
            {
                addJourney(journeyStarter.journey);
            }

            // 2026-11-30: open the new folder and its notebook.
            setSelectedFolderId(newFolder.id);
            setSelectedNotebookId(starterNotebook.id);

            return {
                folder: newFolder,
                notebookId: starterNotebook.id,
                pageId: start.page.id,
                // Set only when the starter is a Journey.
                journeyId: journeyStarter?.journey.journeyId ?? null,
            };
        }

        function handleSelectedFolder(
            folderId: string | null
        )
        {
            // Clicking the same folder closes it.
            if (selectedFolderId === folderId)
            {
                setSelectedFolderId(null);
                return;
            }

            setSelectedFolderId(folderId);

            // Collapse any open notebook when switching folders.
            setSelectedNotebookId(null);

            
        }

    function handleRenameFolder(
        folderId: string,
        title: string
    )
    {

        const updatedAt =
            new Date().toISOString();

        const updatedFolders =
            folders.map((folder) =>
            {
                if (folder.id !== folderId)
                {
                    return folder;
                }

                return {
                    ...folder,
                    title,
                    updatedAt,
                };
            });

        setFolders(updatedFolders);
        saveNotebookFolders(updatedFolders);
    }

    function handleDeleteFolder(
        folderId: string
    )
    {
        const updatedFolders =
            folders.filter(
                (folder) => folder.id !== folderId
            );

        setFolders(updatedFolders);
        saveNotebookFolders(updatedFolders);

         const updatedAt =
            new Date().toISOString();

        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (notebook.folderId !== folderId)
                {
                    return notebook;
                }

                const { folderId: _removed, ...notebookWithoutFolder }
                 = notebook;
                return { ...notebookWithoutFolder, updatedAt,};
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        if (selectedFolderId === folderId)
        {
            setSelectedFolderId(null);
        }
    }


    // CHANGED: assigns a loose notebook to a folder (backs
    // "+ Add Existing Notebook"). Nothing is duplicated — the
    // notebook already exists, this just points it at the folder.
    function handleAssignNotebookToFolder(
        notebookId: string,
        folderId: string
    )
    {
        const updatedNotebooks =
            notebooks.map((notebook) =>
            {

        const updatedAt =
            new Date().toISOString();

                if (notebook.id !== notebookId)
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    folderId,
                    updatedAt,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);
    }

     function handleRemoveNotebookFromFolder(notebookId: string)
    {

        const updatedAt =
            new Date().toISOString();

        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (notebook.id !== notebookId)
                {
                    return notebook;
                }

                const { folderId, ...notebookWithoutFolder } = notebook;
                return { ...notebookWithoutFolder, updatedAt };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);
    }

    // ==================================================
    // Notebook Actions
    // ==================================================

    

    // 2026-11-10: NEW — appends and persists an already-built notebook. Journey builds its
    // own notebook (via createJourney) and adds it through this.
    function handleAddNotebook(notebook: Notebook)
    {
        const updatedNotebooks = [
            ...notebooks,
            notebook,
        ];

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);
    }

    // 2026-12-03: adds a notebook together with its first page, so a
    // new notebook (or Journey) is never empty and the user can start
    // writing right away. The notebook, page and block are built first
    // and each list is saved once. Returns the first page's id.
    function handleAddNotebookWithPage(notebook: Notebook): string
    {
        const start = createPage(notebook.id, notebook.userId);

        const updatedNotebooks = [
            ...notebooks,
            {
                ...notebook,
                pageIds: [...notebook.pageIds, start.page.id],
            },
        ];

        const updatedPages = [
            ...pages,
            start.page,
        ];

        const updatedBlocks = [
            ...blocks,
            ...start.blocks,
        ];

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        setPages(updatedPages);
        savePages(updatedPages);

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);

        return start.page.id;
    }

    // 2026-11-10: now delegates the append/save to handleAddNotebook
    // 2026-12-03: now makes the first page too (handleAddNotebookWithPage)
    // and returns its id, so Notebooks can open it.
    function handleCreateNotebook(): string
    {
        // 2026-11-28: the notebook is owned by the signed-in user.
        const notebook = createNotebook(
            undefined,
            currentUser?.uid ?? null
        );

        const notebookToAdd: Notebook = selectedFolderId
            ? { ...notebook, folderId: selectedFolderId }
            : notebook;

        const pageId = handleAddNotebookWithPage(notebookToAdd);

        setSelectedNotebookId(notebookToAdd.id);

        return pageId;
    }

    function handleSelectedNotebook(
        notebookId: string
    )
    {
        setSelectedNotebookId(notebookId);
    }

    // 2026-12-03: clicking a notebook (or Journey) opens a page instead
    // of showing nothing. Returns the page to open:
    // - the page already open, if it belongs to this notebook
    // - otherwise the notebook's first page (same order as the browser)
    // - an empty notebook gets its first page made now, so older
    //   notebooks without pages work too. Nothing is made otherwise.
    function handleOpenNotebook(notebookId: string): string
    {
        setSelectedNotebookId(notebookId);

        if (selectedPage?.notebookId === notebookId)
        {
            return selectedPage.id;
        }

        // 2026-12-22 (Shaq): back to the page you were last on in it.
        const last = lastPageIn(notebookId);
        if (last && pages.some((page) => page.id === last && page.notebookId === notebookId))
        {
            return last;
        }

        const firstPage = getNotebookPages(pages, notebookId)[0];

        if (firstPage)
        {
            return firstPage.id;
        }

        return handleCreatePage(notebookId).id;
    }

    function handleRenameNotebook(
        notebookId: string,
        title: string
    )
    {

        const updatedAt =
            new Date().toISOString();

        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !== notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    title,
                    updatedAt,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);
    }
    
    function handleDeleteNotebook(notebookId: string)
{
    const pagesToDelete = pages.filter(
        (page) => page.notebookId === notebookId
    );

    const pageIds = pagesToDelete.map((page) => page.id);
    // 2026-12-16 (Shaq, round 17): its pages go to the Trash, with the
    // notebook, so they can come back together.
    const goneNotebook = notebooks.find((notebook) => notebook.id === notebookId);
    pagesToDelete.forEach((page) => putPageInTrash(page, blocks, goneNotebook));

    const updatedNotebooks = notebooks.filter(
        (notebook) => notebook.id !== notebookId
    );

    const updatedPages = pages.filter(
        (page) => page.notebookId !== notebookId
    );

    const updatedBlocks = blocks.filter(
        (block) => !pageIds.includes(block.pageId)
    );

    setNotebooks(updatedNotebooks);
    saveNotebooks(updatedNotebooks);

    setPages(updatedPages);
    savePages(updatedPages);

    setBlocks(updatedBlocks);
    saveBlocks(updatedBlocks);

    if (selectedNotebookId === notebookId)
    {
        setSelectedNotebookId(null);
    }
}

    // ==================================================
    // Page Actions
    // ==================================================

    function handleCreatePage(
        notebookId: string
    )
    {
        // 2026-11-28: the page takes its notebook's owner.
        const { page, blocks: newBlocks } =
            createPage(
                notebookId,
                notebooks.find((item) => item.id === notebookId)?.userId ?? null
            );

        const updatedPages = [
            ...pages,
            page,
        ];

        setPages(updatedPages);
        savePages(updatedPages);

        const updatedBlocks = [
            ...blocks,
            ...newBlocks,
        ];

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);


        const updatedAt =
            new Date().toISOString();


        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !== notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    pageIds: [
                        ...notebook.pageIds,
                        page.id,
                    ], updatedAt,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        return page;
    }

    function handleSelectedPage(
        _pageId: string
    )
    {}

    function handlePageTitleChange(
    title: string
)
{
    if (!selectedPageId)
    {
        return;
    }

    // Find the actual Page before mutating the collection.
    const page =
        pages.find(
            (item) =>
                item.id === selectedPageId
        );

    if (!page)
    {
        return;
    }

    const updatedAt =
        new Date().toISOString();

    const updatedPages =
        pages.map((page) =>
        {
            if (
                page.id !== selectedPageId
            )
            {
                return page;
            }

            return {
                ...page,
                title,
                updatedAt,
            };
        });

    setPages(updatedPages);
    savePages(updatedPages);

    // Page mutation propagates to Notebook.
    const updatedNotebooks =
        notebooks.map((notebook) =>
        {
            if (
                notebook.id !== page.notebookId
            )
            {
                return notebook;
            }

            return {
                ...notebook,
                updatedAt,
            };
        });

    setNotebooks(updatedNotebooks);
    saveNotebooks(updatedNotebooks);
}

    function handleDeletePage(
        pageId: string
    )
    {
    // 2026-12-16 (Shaq, round 17): a copy goes to the Trash first.
    const gone = pages.find((page) => page.id === pageId);
    if (gone) putPageInTrash(gone, blocks);
    const updatedPages = pages.filter(
        (page) => page.id !== pageId
    );

    setPages(updatedPages);
    savePages(updatedPages);

    const updatedBlocks = blocks.filter(
        (block) => block.pageId !== pageId
    );

    setBlocks(updatedBlocks);
    saveBlocks(updatedBlocks);

     const updatedAt =
            new Date().toISOString();
            
    // 2026-11-28: nodeIds follows the pages that are left.
    const nodePages = loadNodePages();
    const mentions = loadMentions();

    const updatedNotebooks = notebooks.map((notebook) => {
        const pageIds =
            notebook.pageIds.filter((id) => id !== pageId);

        return {
            ...notebook,
            pageIds,
            nodeIds: nodeIdsOnPages(pageIds, nodePages, mentions),
            updatedAt,
        };
    });

    setNotebooks(updatedNotebooks);
    saveNotebooks(updatedNotebooks);

   
    // 2026-12-04: a page can have several sessions now (its log);
    // all of them go with the page. Was only the first one.
    getSessionsByPageId(pageId).forEach((session) =>
        deleteSession(
            session.sessionId
        )
    );
    }

     function handleRenamePage(
        pageId: string,
        title: string
    )
    {
        const page =
            pages.find(
                (item) =>
                    item.id === pageId
            );

        if (!page)
        {
            return;
        }

        const updatedAt =
            new Date().toISOString();

        const updatedPages =
            pages.map((page) =>
            {
                if (
                    page.id !== pageId
                )
                {
                    return page;
                }

                return {
                    ...page,
                    title,
                    updatedAt,
                };
            });

        setPages(updatedPages);
        savePages(updatedPages);

        // Page mutation propagates to Notebook.
        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !== page.notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    updatedAt,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);
    }

    // ==================================================
    // Block Actions
    // ==================================================

    // 2026-11-30: content edits and right-click formatting both
    // change a block the same way (block, then page, then notebook
    // timestamps, then the snapshot), so they share this. It was
    // the body of handleUpdateBlock.
    async function updateBlockFields(
        blockId: string,
        // 2026-12-03: spans (formatted parts) can be updated too.
        fields: { content?: Block["content"]; format?: BlockFormat; spans?: FormatSpan[] }
    )
    {
        const block =
            blocks.find(
                (item) =>
                    item.id === blockId
            );

        if (!block)
        {
            return;
        }

        const updatedAt =
            new Date().toISOString();

        // Source object changes first.
        const updatedBlocks =
            blocks.map((block) =>
            {
                if (
                    block.id !== blockId
                )
                {
                    return block;
                }

                return {
                    ...block,
                    ...fields,
                    updatedAt,
                } as Block;
            });


        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);


        // ==================================================
        // Block → Page
        // ==================================================

        const page =
            pages.find(
                (item) =>
                    item.id === block.pageId
            );

        if (!page)
        {
            return;
        }

        const updatedPages =
            pages.map((page) =>
            {
                if (
                    page.id !== block.pageId
                )
                {
                    return page;
                }

                return {
                    ...page,
                    updatedAt,
                };
            });

        setPages(updatedPages);
        savePages(updatedPages);


        // ==================================================
        // Page → Notebook
        // ==================================================

        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !== page.notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    updatedAt,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        // Snapshot
        const currentSnapshot = loadCurrentSnapshot();
        const userId = currentUser?.uid;

        if (!userId) {
            return;
        }
        const snapshot =
            currentSnapshot ??
            await createSnapshot(userId!);

        const updatedSnapshot =
            updateBlockSnapshot(snapshot);

        saveCurrentSnapshot(updatedSnapshot);
    }

    async function handleUpdateBlock(
        blockId: string,
        content: any
    )
    {
        // 2026-12-03: formatted parts move with the edit, saved together
        // with the new text.
        const block = blocks.find((item) => item.id === blockId);

        if (block?.spans && typeof block.content === "string" && typeof content === "string")
        {
            await updateBlockFields(blockId, {
                content,
                spans: shiftSpans(block.spans, block.content, content),
            });
            return;
        }

        await updateBlockFields(blockId, { content });
    }

    // 2026-11-30: right-click formatting. undefined removes the
    // block's format, so it goes back to its type's defaults.
    // 2026-12-03: options.spans, when given, saves the block's formatted
    // parts in the same write (a whole-block change also updates them).
    async function handleFormatBlock(
        blockId: string,
        format: BlockFormat | undefined,
        options?: { spans: FormatSpan[] | undefined }
    )
    {
        await updateBlockFields(blockId, options ? { format, spans: options.spans } : { format });
    }

    // 2026-12-03: formatting on highlighted text. undefined = none left.
    async function handleFormatSpans(
        blockId: string,
        spans: FormatSpan[] | undefined
    )
    {
        await updateBlockFields(blockId, { spans });
    }


    function handleCreateBlockAfter(
        blockId: string
    )
    {
        if (!selectedPage)
        {
            return;
        }

        const now =
            new Date().toISOString();

        const newBlock: Block =
        {
            id: crypto.randomUUID(),

            pageId:
                selectedPage.id,

            type: "empty",

            content: "",

            createdAt: now,
            updatedAt: now,
        } as Block;


        const updatedBlocks =
        [
            ...blocks,
            newBlock,
        ];

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);


        const updatedPages =
            pages.map((page) =>
            {
                if (
                    page.id !== selectedPage.id
                )
                {
                    return page;
                }

                const index =
                    page.blockIds.indexOf(
                        blockId
                    );

                const newBlockIds =
                    [...page.blockIds];

                newBlockIds.splice(
                    index + 1,
                    0,
                    newBlock.id
                );

                return {
                    ...page,

                    blockIds:
                        newBlockIds,

                    updatedAt: now,
                };
            });

        setPages(updatedPages);
        savePages(updatedPages);


        // Page changed → Notebook changed.
        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !==
                    selectedPage.notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    updatedAt: now,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        setFocusedBlockId(
            newBlock.id
        );
    }


    function handleDeleteBlock(
        blockId: string
    )
    {
        if (!selectedPage)
        {
            return;
        }

        const page =
            pages.find(
                (p) =>
                    p.id === selectedPage.id
            );

        if (!page)
        {
            return;
        }

        if (
            page.blockIds.length <= 1
        )
        {
            // 2026-11-29: a page keeps at least one block, so a task
            // card that is the only block becomes an empty one.
            if (blocks.find((item) => item.id === blockId)?.type === "task")
            {
                handleConvertBlock(blockId, "empty", "");
            }

            return;
        }

        const deletedIndex =
            page.blockIds.indexOf(
                blockId
            );

        const previousBlockId =
            page.blockIds[
                deletedIndex - 1
            ] ?? null;


        const updatedBlocks =
            blocks.filter(
                (block) =>
                    block.id !== blockId
            );

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);


        const updatedAt =
            new Date().toISOString();

        const updatedPages =
            pages.map((page) =>
            {
                if (
                    page.id !== selectedPage.id
                )
                {
                    return page;
                }

                return {
                    ...page,

                    blockIds:
                        page.blockIds.filter(
                            (id) =>
                                id !== blockId
                        ),

                    updatedAt,
                };
            });

        setPages(updatedPages);
        savePages(updatedPages);


        // Page changed → Notebook changed.
        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !== page.notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    updatedAt,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        setFocusedBlockId(
            previousBlockId
        );
    }


    // 2026-12-04: the text of a block and its formatted parts, whatever
    // its type (checklist items are joined into lines). A command typed
    // with "/" (e.g. "/heading") is not text and is left out.
    function blockText(block: Block): { text: string; spans: FormatSpan[] | undefined }
    {
        const joined =
            typeof block.content === "string"
                ? { text: block.content, spans: block.spans }
                : Array.isArray(block.content)
                    ? joinWithSpans((block.content as ChecklistItem[])
                        .map((item) => ({ text: item.text, spans: item.spans })))
                    : { text: "", spans: undefined };

        return /^\/\S*$/.test(joined.text.trim())
            ? { text: "", spans: undefined }
            : joined;
    }

    // 2026-12-04: the new type's content and formatted parts, made from
    // what the block held. Text, heading, list and empty keep one piece
    // of text; a checklist gets one item per line (each with its parts).
    function carryBlockContent(
        block: Block,
        type: BlockType,
        fallback: any
    ): { content: any; spans: FormatSpan[] | undefined; titled?: boolean }
    {
        if (type === "divider" || type === "task")
        {
            return { content: fallback, spans: undefined };
        }

        if (type === "checklist" && block.type === "checklist")
        {
            return { content: block.content, spans: undefined };
        }

        const { text, spans } = blockText(block);

        if (type === "checklist")
        {
            // 2026-12-22 (Shaq): a list's title line stays the checklist's title.
            const lines = splitLinesWithSpans(text, spans);
            const titleFirst = block.type === "list" && Boolean(block.titled) && (lines[0]?.text.trim() ?? "") !== "";
            const items = lines
                .map((line, index) => ({ line, index }))
                .filter(({ line }) => line.text.trim() !== "")
                .map(({ line, index }) => ({
                    id: crypto.randomUUID(),
                    text: line.text,
                    checked: false,
                    ...(line.spans ? { spans: line.spans } : {}),
                    ...(titleFirst && index === 0 ? { heading: true } : {}),
                }));

            return { content: items.length > 0 ? items : fallback, spans: undefined };
        }

        // 2026-12-22 (Shaq): a new list has a title line first. A list
        // keeps what it had; a checklist's title stays the title.
        if (type === "list")
        {
            const titled = block.type === "list"
                ? Boolean(block.titled)
                : block.type === "checklist"
                    ? Boolean(Array.isArray(block.content) && block.content.find((item: { text: string }) => item.text.trim() !== "")?.heading)
                    : true;
            return { content: text, spans, titled };
        }

        return { content: text, spans };
    }

    function handleConvertBlock(
        blockId: string,
        type: BlockType,
        content: any
    )
    {
        const block =
            blocks.find(
                (item) =>
                    item.id === blockId
            );

        if (!block)
        {
            return;
        }

        // 2026-12-11 (Shaq): "/task" typed on a new line inside a text
        // block. The text above stays where it is, and the chosen block
        // goes right after it (a task opens its editor there).
        if (content && typeof content.splitKeep === "string")
        {
            handleSplitToBlock(block, content.splitKeep, type);
            return;
        }

        if (
            block.type === type &&
            block.content === content
        )
        {
            return;
        }

        // 2026-12-04: the block keeps what was written in it; only its
        // type changes (text becomes heading, list lines become
        // checklist items, and back). The menus pass empty content, which
        // is only used when there is nothing to carry over. A divider has
        // no text, so it starts empty as before.
        const carried = carryBlockContent(block, type, content);

        // 2026-12-07: "/task" turns the block into a new blank task.
        // Priority, mood and status get defaults; the block's text (if
        // any) becomes the title. The task card then opens its editor
        // so the title and due date can be set (TaskBlock).
        if (type === "task" && !content?.taskId)
        {
            const task = createBlankTask(blockText(block).text.trim());

            handleCreateTask(task);
            carried.content = { taskId: task.id };
        }

        const updatedAt =
            new Date().toISOString();

        const updatedBlocks =
            blocks.map((block) =>
            {
                if (
                    block.id !== blockId
                )
                {
                    return block;
                }

                // 2026-12-03: a new type starts with new content, so the
                // old formatted parts no longer fit and are dropped.
                // 2026-12-04: they're kept when the text is unchanged
                // (e.g. text to heading).
                // 2026-12-04: formatted parts come along too.
                // 2026-12-19 (Shaq): a comment carries who wrote it.
                return {
                    ...block,
                    type,
                    content: carried.content,
                    spans: carried.spans,
                    titled: type === "list" ? carried.titled : undefined,
                    ...(type === "comment" ? { by: commentAuthor(), createdAt: updatedAt } : {}),
                    updatedAt,
                };
            });

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);


        // Block conversion changes the Page.
        const page =
            pages.find(
                (item) =>
                    item.id === block.pageId
            );

        if (!page)
        {
            return;
        }

        const updatedPages =
            pages.map((page) =>
            {
                if (
                    page.id !== block.pageId
                )
                {
                    return page;
                }

                return {
                    ...page,
                    updatedAt,
                };
            });

        setPages(updatedPages);
        savePages(updatedPages);


        // Page mutation propagates to Notebook.
        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !== page.notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    updatedAt,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);


        // Force UI sync boundary.
        setFocusedBlockId(
            blockId
        );
    }


    // 2026-12-11: see handleConvertBlock. Keeps the text before the
    // "/command" line in this block and adds the new block after it.
    function handleSplitToBlock(
        block: Block,
        keep: string,
        type: BlockType
    )
    {
        const now = new Date().toISOString();
        const newId = crypto.randomUUID();

        let content: unknown = "";
        if (type === "task")
        {
            const task = createBlankTask("");
            handleCreateTask(task);
            content = { taskId: task.id };
        }
        else if (type === "checklist")
        {
            content = [];
        }
        else if (type === "divider")
        {
            content = null;
        }

        const newBlock = {
            id: newId,
            pageId: block.pageId,
            type,
            content,
            ...(type === "comment" ? { by: commentAuthor() } : {}),
            // 2026-12-23 (Shaq): a list made here starts with its title line too.
            ...(type === "list" ? { titled: true } : {}),
            createdAt: now,
            updatedAt: now,
        } as Block;

        const updatedBlocks = [
            ...blocks.map((item) =>
            {
                if (item.id !== block.id)
                {
                    return item;
                }

                const spans = item.spans
                    ?.filter((span) => span.start < keep.length)
                    .map((span) => ({ ...span, end: Math.min(span.end, keep.length) }));

                return { ...item, content: keep, spans, updatedAt: now } as Block;
            }),
            newBlock,
        ];

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);

        const updatedPages = pages.map((page) =>
        {
            if (page.id !== block.pageId)
            {
                return page;
            }

            const blockIds = [...page.blockIds];
            blockIds.splice(blockIds.indexOf(block.id) + 1, 0, newId);

            return { ...page, blockIds, updatedAt: now };
        });

        setPages(updatedPages);
        savePages(updatedPages);

        const notebookId = pages.find((page) => page.id === block.pageId)?.notebookId;
        const updatedNotebooks = notebooks.map((notebook) =>
            notebook.id === notebookId ? { ...notebook, updatedAt: now } : notebook);

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        setFocusedBlockId(newId);
    }


    function handleCreateBlockAtEnd()
    {
        if (!selectedPage)
        {
            return;
        }

        const now =
            new Date().toISOString();

        const newBlock: Block =
        {
            id: crypto.randomUUID(),

            pageId:
                selectedPage.id,

            type: "empty",

            content: "",

            createdAt: now,
            updatedAt: now,
        } as Block;


        const updatedBlocks =
        [
            ...blocks,
            newBlock,
        ];

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);


        const updatedPages =
            pages.map((page) =>
            {
                if (
                    page.id !== selectedPage.id
                )
                {
                    return page;
                }

                return {
                    ...page,

                    blockIds:
                    [
                        ...page.blockIds,
                        newBlock.id,
                    ],

                    updatedAt: now,
                };
            });

        setPages(updatedPages);
        savePages(updatedPages);


        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !==
                    selectedPage.notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    updatedAt: now,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);

        setFocusedBlockId(
            newBlock.id
        );
    }


    // ==================================================
    // Canvas Actions
    // ==================================================

    function handleCanvasClick(
        event: React.MouseEvent
    )
    {
        const target =
            event.target as HTMLElement;

        // 2026-12-10 (Shaq): clicks inside a popup (the task editor that
        // opens after "/task") reach here too, because React passes them up
        // through the page even though the popup isn't on the page. They
        // made a new block and took the cursor away from the popup. Only a
        // click on the page itself, outside every block, adds a block.
        if (
            !(event.currentTarget as HTMLElement).contains(target) ||
            target.closest("[data-block]")
        )
        {
            return;
        }

        handleCreateBlockAtEnd();
    }


    function handleInsertTaskBlock(
        taskId: string
    ): string | undefined
    {
        if (!selectedPage)
        {
            return;
        }

        const now =
            new Date().toISOString();

        const taskBlock: Block =
        {
            id: crypto.randomUUID(),

            pageId:
                selectedPage.id,

            type: "task",

            content:
            {
                taskId,
            },

            createdAt: now,
            updatedAt: now,
        } as Block;


        const updatedBlocks =
        [
            ...blocks,
            taskBlock,
        ];

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);


        const updatedPages =
            pages.map((page) =>
            {
                if (
                    page.id !== selectedPage.id
                )
                {
                    return page;
                }

                return {
                    ...page,

                    blockIds:
                    [
                        ...page.blockIds,
                        taskBlock.id,
                    ],

                    updatedAt: now,
                };
            });

        setPages(updatedPages);
        savePages(updatedPages);


        const updatedNotebooks =
            notebooks.map((notebook) =>
            {
                if (
                    notebook.id !==
                    selectedPage.notebookId
                )
                {
                    return notebook;
                }

                return {
                    ...notebook,
                    updatedAt: now,
                };
            });

        setNotebooks(updatedNotebooks);
        saveNotebooks(updatedNotebooks);


        // Focus the newly inserted task block.
        setFocusedBlockId(
            taskBlock.id
        );

        // Close the picker.
        setShowTaskPicker(false);

        // 2026-12-11
        return taskBlock.id;
    }


    // ==================================================
    // Task Actions
    // ==================================================

    // 2026-11-29: puts [[Name]] on the open page as its own block, which
    // makes or reuses the node exactly as typing it does.
    function handleInsertNodeBlock(title: string): string | null
    {
        if (!selectedPage)
        {
            return "Open a page first.";
        }

        const name = title.trim();

        if (name === "" || /[\[\]]/.test(name))
        {
            return "Type a node name without [ or ].";
        }

        const now = new Date().toISOString();

        const nodeBlock: Block =
        {
            ...createEmptyBlock(selectedPage.id),
            type: "text",
            content: `[[${name}]]`,
        };

        const updatedBlocks = [...blocks, nodeBlock];

        setBlocks(updatedBlocks);
        saveBlocks(updatedBlocks);

        savePages(pages.map((page) =>
            page.id === selectedPage.id
                ? {
                    ...page,
                    blockIds: [...page.blockIds, nodeBlock.id],
                    updatedAt: now,
                }
                : page
        ));

        syncPageMentions(selectedPage.id, currentUser?.uid ?? null);
        afterNodeChange();

        return null;
    }

    function handleEditTask(
        updatedTask: Task
    )
    {
        // 2026-12-12: change the one task in the SAVED list, not in this
        // page's copy, so other tasks are never put back to how they were
        // when the page opened (that undid completed tasks).
        const updatedTasks =
            loadTasks().map((task) =>
            {
                if (
                    task.id !== updatedTask.id
                )
                {
                    return task;
                }

                return updatedTask;
            });

        setTasks(updatedTasks);
        saveTasks(updatedTasks);
    }


    function handleDeleteTask(
        taskId: string
    )
    {
        // 2026-12-12: from the saved list (see handleEditTask).
        const updatedTasks =
            loadTasks().filter(
                (task) =>
                    task.id !== taskId
            );

        setTasks(updatedTasks);
        saveTasks(updatedTasks);
    }


    // 2026-12-07: the defaults a task made with "/task" starts with.
    function createBlankTask(title: string): Task
    {
        const now = new Date().toISOString();

        return {
            id: crypto.randomUUID(),
            userId: currentUser?.uid ?? null,
            createdAt: now,
            updatedAt: now,
            completedAt: null,

            title,
            notes: "",
            completed: false,
            mood: "Focused",
            status: "In Progress",
            priority: "Medium",
            dueDate: "",
            checklist: [],
        };
    }


    function handleCreateTask(
        task: Task
    )
    {
        // 2026-12-12: added to the saved list (see handleEditTask).
        const updated =
        [
            ...loadTasks(),
            task,
        ];

        setTasks(updated);
        saveTasks(updated);
    }


    // 2026-12-07: "+ Create New Task" on a notebook or journey page
    // also puts the new task on that page, so it doesn't need
    // "+ Add Task" afterwards. "Remove from Page" takes it off.
    function handleCreateTaskOnPage(
        task: Task
    )
    {
        handleCreateTask(task);
        handleInsertTaskBlock(task.id);
    }

    // 2026-12-11 (Shaq): "+ Create New Task" puts a blank task card on
    // the page straight away, at the bottom, and scrolls to it. Its
    // editor opens on top (TaskBlock does that for a blank, focused
    // task); close it and the card stays, with fields you can fill in
    // right on the card. You never leave the page.
    function handleNewTaskOnPage()
    {
        if (!selectedPage)
        {
            return;
        }

        const task = createBlankTask("");

        handleCreateTask(task);
        const blockId = handleInsertTaskBlock(task.id);

        window.setTimeout(() =>
        {
            document
                .querySelector(`[data-block-id="${blockId}"]`)
                ?.scrollIntoView({ block: "center", behavior: "smooth" });
        }, 60);
    }


    // ==================================================
    // Knowledge Actions (2026-11-28)
    // ==================================================

    // Runs when you leave a block: turns [[ ]] into node mentions.
    function handlePageEditEnd()
    {
        if (
            selectedPageId &&
            syncPageMentions(selectedPageId, currentUser?.uid ?? null)
        )
        {
            reloadData();
        }
    }

    // 2026-11-29: subnodes of the open page's node.
    function afterNodeChange()
    {
        reloadData();

        if (currentUser?.uid)
        {
            void autoSync(currentUser.uid).then(reloadData);
        }
    }

    function handleAddSubnode(title: string): string | null
    {
        if (!selectedPageId)
        {
            return "Page not found.";
        }

        const message =
            addSubnode(selectedPageId, title, currentUser?.uid ?? null);

        afterNodeChange();

        return message;
    }

    function handleRemoveSubnode(linkId: string)
    {
        deleteLink(linkId, currentUser?.uid ?? null);

        afterNodeChange();
    }

    // Returns a message if the change couldn't be made.
    function handleTogglePageVisibility(): string | null
    {
        const userId = currentUser?.uid;

        if (!userId)
        {
            return "Sign in to publish.";
        }

        // Read storage, not state, for the current visibility.
        const page =
            loadPages().find(
                (item) => item.id === selectedPageId
            );

        if (!page)
        {
            return "Page not found.";
        }

        let message: string | null = null;

        if (page.visibility === "public")
        {
            unpublishPage(page.id, userId);
        }
        else
        {
            message = publishPageFromEditor(page.id, userId);
        }

        reloadData();

        // Update the shared copy now instead of waiting.
        void autoSync(userId).then(reloadData);

        return message;
    }

    // ==================================================
    // Return
    // ==================================================

    return {
        notebooks,
        pages,
        blocks,
        tasks,
        folders,

        selectedNotebookId,
        selectedPageId,
        focusedBlockId,
        showTaskPicker,

        setShowTaskPicker,

        selectedPage,

        handleCreateNotebook,
        // 2026-11-10: exposed for Journey
        handleAddNotebook,
        // 2026-12-03
        handleAddNotebookWithPage,
        handleOpenNotebook,
        handleSelectedNotebook,
        handleRenameNotebook,

        handleCreatePage,
        handleSelectedPage,
        handlePageTitleChange,

        handleUpdateBlock,
        // 2026-11-30
        handleFormatBlock,
        // 2026-12-03
        handleFormatSpans,
        handleCreateBlockAfter,
        handleDeleteBlock,

        handleDeletePage,
        handleRenamePage,
        handleDeleteNotebook,

        handleCreateBlockAtEnd,
        handleCanvasClick,
        handleInsertTaskBlock,
        // 2026-11-29
        handleInsertNodeBlock,

        handleEditTask,
        handleDeleteTask,
        handleConvertBlock,
        handleCreateTask,
        handleCreateTaskOnPage,
        // 2026-12-11
        handleNewTaskOnPage,

        reloadData,

        // 2026-11-28
        handlePageEditEnd,
        handleTogglePageVisibility,
        // 2026-11-29
        handleAddSubnode,
        handleRemoveSubnode,

        selectedFolderId,
        handleSelectedFolder,
        handleCreateFolder,
        handleDeleteFolder,
        handleRenameFolder,
        handleAssignNotebookToFolder,
        handleRemoveNotebookFromFolder,
    };
}
