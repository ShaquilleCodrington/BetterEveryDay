// ======================================================
// googleCalendar.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq, Assignment 5 R&D): writes reminders to the person's
// MAIN Google Calendar, with the alert minutes they chose, so Google
// alerts them even when BetterEveryDay is closed.
//
// How it works with a web app only (no server):
// - Google Identity Services "token model": a button press asks Google
//   for a short-lived access token (about an hour). No refresh token,
//   nothing stored on our side. sessionStorage keeps it for the tab.
// - Scope: calendar.events.owned = create/change/delete events on
//   calendars the person owns. It can't touch calendars shared with them.
// - Writing is one-way: the reminder is the source of truth and
//   overwrites its event on save. Each event carries the reminder id in a
//   private field.
// - When the token has expired, the reminder is marked googlePending and a
//   "Sync now" button (a user gesture, which Google requires) catches up.
//
// Needs VITE_GOOGLE_CLIENT_ID (a Web OAuth client from Google Cloud with
// the live site, test site and localhost as JavaScript origins). Without
// it the feature shows as "not set up" and nothing is sent anywhere.
// ======================================================

import { useEffect, useState } from "react";
import type { Reminder } from "../../Data/reminders";
import { endTime, nextDay, rrule } from "../../Features/schedule/schedule";

export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events.owned";
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const TOKEN_KEY = "bettereveryday:googleToken";      // sessionStorage
const LINKED_KEY = "bettereveryday:googleCalendar";  // localStorage: "linked"
export const GOOGLE_EVENT = "bettereveryday:googleCalendarChange";
const EVENT = GOOGLE_EVENT;

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: TokenResponse) => void };
type GoogleOAuth = {
    initTokenClient: (cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: unknown) => void }) => TokenClient;
    revoke: (token: string, done?: () => void) => void;
};
declare global {
    interface Window { google?: { accounts?: { oauth2?: GoogleOAuth } } }
}

export type GoogleStatus = "unavailable" | "disconnected" | "connected";

function clientId(): string {
    return (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "";
}

function readToken(): { token: string; expires: number } | null {
    try {
        const raw = sessionStorage.getItem(TOKEN_KEY);
        if (!raw) return null;
        const t = JSON.parse(raw);
        return t.expires > Date.now() + 60000 ? t : null;
    } catch {
        return null;
    }
}

export function googleStatus(): GoogleStatus {
    if (!clientId()) return "unavailable";
    return localStorage.getItem(LINKED_KEY) === "linked" ? "connected" : "disconnected";
}

export function hasValidToken(): boolean {
    return readToken() !== null;
}

function changed() {
    window.dispatchEvent(new Event(EVENT));
}

export function useGoogleCalendar() {
    const [status, setStatus] = useState<GoogleStatus>(googleStatus);
    const [tokenOk, setTokenOk] = useState(hasValidToken);
    useEffect(() => {
        const update = () => { setStatus(googleStatus()); setTokenOk(hasValidToken()); };
        window.addEventListener(EVENT, update);
        const id = window.setInterval(update, 60000);
        return () => { window.removeEventListener(EVENT, update); window.clearInterval(id); };
    }, []);
    return { status, tokenOk };
}

let gisLoading: Promise<void> | null = null;
function loadGis(): Promise<void> {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (!gisLoading) {
        gisLoading = new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://accounts.google.com/gsi/client";
            s.async = true;
            s.onload = () => resolve();
            s.onerror = () => { gisLoading = null; reject(new Error("Could not load Google sign-in.")); };
            document.head.appendChild(s);
        });
    }
    return gisLoading;
}

// Load the Google script early (Settings page), so the button press can
// open Google's window straight away; browsers block popups that open
// after a wait.
export function preloadGoogle(): void {
    if (clientId()) void loadGis().catch(() => {});
}

// Must be called from a click. Resolves once Google hands back a token.
export function connectGoogleCalendar(): Promise<void> {
    const id = clientId();
    if (!id) return Promise.reject(new Error("Google Calendar isn't set up on this site yet."));
    return loadGis().then(() => new Promise<void>((resolve, reject) => {
        const oauth = window.google!.accounts!.oauth2!;
        const client = oauth.initTokenClient({
            client_id: id,
            scope: CALENDAR_SCOPE,
            callback: (r) => {
                if (!r.access_token) { reject(new Error(r.error || "Google didn't give permission.")); return; }
                sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 }));
                localStorage.setItem(LINKED_KEY, "linked");
                changed();
                resolve();
            },
            error_callback: () => reject(new Error("The Google window was closed.")),
        });
        client.requestAccessToken({ prompt: localStorage.getItem(LINKED_KEY) === "linked" ? "" : "consent" });
    }));
}

export function disconnectGoogleCalendar(): void {
    const t = readToken();
    if (t) window.google?.accounts?.oauth2?.revoke(t.token);
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(LINKED_KEY);
    changed();
}

// 2026-12-12 (Shaq): the Google event is made from a Reminder (its own
// record), not from the task, so a task never carries Google details.
function eventBody(reminder: Reminder) {
    const s = reminder.schedule;
    const day = reminder.day;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const start = s.allDay ? { date: day } : { dateTime: `${day}T${s.start}:00`, timeZone: zone };
    const end = s.allDay
        ? { date: nextDay(day, "daily")! }
        : { dateTime: `${day}T${endTime(s)}:00`, timeZone: zone };
    return {
        summary: reminder.title || "Reminder",
        description: [reminder.notes, "Added by BetterEveryDay"].filter(Boolean).join("\n\n"),
        start,
        end,
        recurrence: rrule(s.repeat),
        transparency: s.busy ? "opaque" : "transparent",
        reminders: { useDefault: false, overrides: s.reminders.slice(0, 5).map((minutes) => ({ method: "popup", minutes })) },
        extendedProperties: { private: { betterEveryDayReminderId: reminder.id } },
    };
}

async function call(method: string, url: string, body?: unknown): Promise<Response> {
    const t = readToken();
    if (!t) throw new NeedsGoogle();
    const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${t.token}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) { sessionStorage.removeItem(TOKEN_KEY); changed(); throw new NeedsGoogle(); }
    return res;
}

export class NeedsGoogle extends Error {
    constructor() { super("Google Calendar needs you to sync again."); }
}

// Creates or updates the reminder's event. Returns the reminder with its
// event id (and googlePending cleared), or with googlePending set when
// Google can't be reached right now.
export async function syncReminderToGoogle(reminder: Reminder): Promise<Reminder> {
    const s = reminder.schedule;
    if (!s.google || !reminder.day || googleStatus() !== "connected") return reminder;
    try {
        let res = s.googleEventId
            ? await call("PATCH", `${API}/${encodeURIComponent(s.googleEventId)}`, eventBody(reminder))
            : await call("POST", API, eventBody(reminder));
        if (res.status === 404 || res.status === 410) res = await call("POST", API, eventBody(reminder)); // deleted in Google: make a new one
        if (!res.ok) throw new Error(`Google Calendar said ${res.status}`);
        const event = await res.json();
        return { ...reminder, schedule: { ...s, googleEventId: event.id, googlePending: false } };
    } catch (e) {
        if (!(e instanceof NeedsGoogle)) console.warn("[googleCalendar]", e);
        return { ...reminder, schedule: { ...s, googlePending: true } };
    }
}

export async function deleteReminderFromGoogle(reminder: Reminder): Promise<void> {
    const id = reminder.schedule.googleEventId;
    if (!id || googleStatus() !== "connected") return;
    try {
        await call("DELETE", `${API}/${encodeURIComponent(id)}`);
    } catch {
        // Leave it: the event stays in Google until the next sync.
    }
}
