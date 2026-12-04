
{/* Nothing outside of this feature should be reading
         or writing LocalStorage directly for 
            sessions. */}


import
{
    loadSessions,
    updateSession,
    // 2026-12-04: for folding a page's older sessions into one.
    saveSessions,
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
// stays the time the first part began. Starting after End Session
// carries on the same session (the next part is added to it) instead
// of making a new one; it's open again until the next End Session.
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
        endedAt: undefined,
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

// 2026-12-04: the page's session: its newest one, ended or not. A page
// keeps one session that grows (Start after End adds to it); pages with
// more than one from before show their newest here and all in the log.
export function getActiveSessionForPage(
    pageId: string
)
{
    return loadSessions()
        .filter(
            (session) =>
                session.pageId === pageId
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

// 2026-12-04: "First", "Second", ... for the session buttons and log.
const ORDINALS = [
    "First", "Second", "Third", "Fourth", "Fifth",
    "Sixth", "Seventh", "Eighth", "Ninth", "Tenth",
];

export function ordinalWord(n: number): string
{
    if (n >= 1 && n <= ORDINALS.length)
    {
        return ORDINALS[n - 1];
    }

    const tens = n % 100;
    const suffix =
        tens >= 11 && tens <= 13 ? "th"
            : n % 10 === 1 ? "st"
            : n % 10 === 2 ? "nd"
            : n % 10 === 3 ? "rd"
            : "th";

    return `${n}${suffix}`;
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

// 2026-12-04: a page keeps one session; every start adds the next part
// (fifth, sixth, ...). Pages saved before that can have several
// sessions. This folds them into the oldest one: all their parts in
// time order (an older session without parts becomes one part from its
// start to its end), the newest name and planned duration, the newest
// status. The others are removed. Total time is unchanged. Returns
// true when something was folded.
export function mergePageSessions(
    pageId: string
): boolean
{
    const all = loadSessions();
    const pageSessions = all
        .filter((session) => session.pageId === pageId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    if (pageSessions.length < 2)
    {
        return false;
    }

    const oldest = pageSessions[0];
    const newest = pageSessions[pageSessions.length - 1];

    const parts: SessionPart[] = pageSessions
        .flatMap((session) =>
            session.parts && session.parts.length > 0
                ? session.parts
                : session.startedAt
                    ? [{ startedAt: session.startedAt, endedAt: session.endedAt }]
                    : []
        )
        .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

    const merged: JourneySession =
    {
        ...oldest,
        type: newest.type,
        plannedDuration: newest.plannedDuration,
        mood: newest.mood,
        goal: newest.goal,
        status: newest.status,
        startedAt: parts[0]?.startedAt ?? oldest.startedAt,
        endedAt: newest.endedAt,
        parts,
    };

    merged.actualDuration = getSessionDuration(merged);

    const removed = new Set(pageSessions.slice(1).map((session) => session.sessionId));

    saveSessions(
        all
            .filter((session) => !removed.has(session.sessionId))
            .map((session) => session.sessionId === oldest.sessionId ? merged : session)
    );

    return true;
}
