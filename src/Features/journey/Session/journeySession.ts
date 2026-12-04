
{/* Nothing outside of this feature should be reading
         or writing LocalStorage directly for 
            sessions. */}


import
{
    loadSessions,
    updateSession,
}
from "../Storage/sessionStorage";


export type SessionMood =
    | "Focused"
    | "Planning"
    | "Recharge";


export type SessionStatus =
    | "Planning"
    | "Active"
    | "Completed";


// 2026-12-04: one stretch of work inside a session. A page's session can
// be started and stopped several times ("Session 1", "Session 2", ...);
// each start/stop is a part. End Session closes the whole session.
export interface SessionPart
{
    startedAt: string;
    endedAt?: string;
}


export interface JourneySession
{
    sessionId: string;
    journeyId: string;
    pageId: string;

    status: SessionStatus;
    createdAt: string;
    startedAt?: string;
    endedAt?: string;

    type: string;
    plannedDuration: number;
    mood: SessionMood;
    goal: string;

    
    actualDuration?: number;

    // 2026-12-04: the start/stop parts, oldest first. Sessions saved
    // before this have none and still use startedAt/endedAt.
    parts?: SessionPart[];
}

// 2026-12-04: the preset a page's session starts from.
export const DEFAULT_SESSION_MINUTES = 45;

// ======================================================
// LOOKUPS
// ======================================================

export function getSessionById(
    sessionId: string
)
{
    return loadSessions().find(
        (session) =>
            session.sessionId === sessionId
    );
}

export function getSessionByPageId(
    pageId: string
)
{
    return loadSessions().find(
        (session) =>
            session.pageId === pageId
    );
}

export function getSessionsByJourneyId(
    journeyId: string
)
{
    return loadSessions().filter(
        (session) =>
            session.journeyId === journeyId
    );
}

// ======================================================
// SESSION LIFECYCLE
// ======================================================

// 2026-12-04: also starts a new part, so a session can be started
// again after it was stopped (Session 1, Session 2, ...). startedAt
// stays the time the first part began.
export function startSession(
    sessionId: string
)
{
    const session =
        getSessionById(sessionId);

    if (!session || isSessionRunning(session))
    {
        return null;
    }

    const now = new Date().toISOString();

    const updatedSession: JourneySession =
    {
        ...session,
        status: "Active",
        startedAt: session.startedAt ?? now,
        parts: [
            ...(session.parts ?? []),
            { startedAt: now },
        ],
    };

    updateSession(updatedSession);

    return updatedSession;
}

// 2026-12-04: stops the running part; the session stays open so it
// can be started again.
export function stopSession(
    sessionId: string
)
{
    const session =
        getSessionById(sessionId);

    if (!session || !isSessionRunning(session))
    {
        return null;
    }

    const updatedSession: JourneySession =
        closeRunningPart(session, new Date().toISOString());

    updateSession(updatedSession);

    return updatedSession;
}

// 2026-12-04: also stops a running part and saves the actual duration
// (the parts added up).
export function endSession(
    sessionId: string
)
{
    const session =
        getSessionById(sessionId);

    if (!session)
    {
        return null;
    }

    const now = new Date().toISOString();

    const closed: JourneySession =
    {
        ...closeRunningPart(session, now),
        status: "Completed",
        endedAt: now,
    };

    const updatedSession: JourneySession =
    {
        ...closed,
        actualDuration: getSessionDuration(closed),
    };

    updateSession(updatedSession);

    return updatedSession;
}

// 2026-12-04: is a part running right now?
export function isSessionRunning(
    session: JourneySession
)
{
    const parts = session.parts ?? [];

    return (
        session.status === "Active" &&
        parts.length > 0 &&
        !parts[parts.length - 1].endedAt
    );
}

function closeRunningPart(
    session: JourneySession,
    endedAt: string
): JourneySession
{
    const parts = session.parts ?? [];

    if (parts.length === 0 || parts[parts.length - 1].endedAt)
    {
        return session;
    }

    return {
        ...session,
        parts: [
            ...parts.slice(0, -1),
            { ...parts[parts.length - 1], endedAt },
        ],
    };
}

// 2026-12-04: the page's open session (not yet ended), newest first.
// Ended sessions stay saved as the page's history; once the open one
// is ended, the page starts again from the preset.
export function getActiveSessionForPage(
    pageId: string
)
{
    return loadSessions()
        .filter(
            (session) =>
                session.pageId === pageId &&
                session.status !== "Completed"
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

// 2026-12-04: every session on a page (for the page's log), newest first.
export function getSessionsByPageId(
    pageId: string
)
{
    return loadSessions()
        .filter((session) => session.pageId === pageId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// 2026-12-04: one part's length in milliseconds (a running part counts
// up to now).
export function getPartMilliseconds(
    part: SessionPart
)
{
    const end = part.endedAt
        ? new Date(part.endedAt).getTime()
        : Date.now();

    return Math.max(0, end - new Date(part.startedAt).getTime());
}

// 2026-12-04: with parts, the actual duration is the parts added up
// (time between parts isn't counted). Without parts (older sessions),
// it is still start to end. Minutes, rounded down, as before.
export function getSessionDuration(
    session: JourneySession
)
{
    if (session.parts && session.parts.length > 0)
    {
        const finished =
            session.parts.filter((part) => part.endedAt);

        const total =
            finished.reduce(
                (sum, part) => sum + getPartMilliseconds(part),
                0
            );

        return Math.floor(total / 1000 / 60);
    }

    if(
        !session.startedAt ||
        !session.endedAt
    )
    {
        return 0;
    }


    const start =
        new Date(
            session.startedAt
        ).getTime();


    const end =
        new Date(
            session.endedAt
        ).getTime();


    const difference =
        end - start;


    return Math.floor(
        difference / 1000 / 60
    );
}
