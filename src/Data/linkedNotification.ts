// ======================================================
// linkedNotification.ts           (added 2026-12-29 (Shaq))
// ------------------------------------------------------
// A computer notification tied to an alarm inside the app.
// Closing the notification (its X, or swiping it away)
// also stops the alarm in BetterEveryDay, so you never have
// to stop it twice; stopping it in the app closes the
// notification too (call the function this returns).
// Clicking the notification just brings the app forward.
//
// Limits: the browser only reports a close while the app's
// tab is open, and a notification that has moved into the
// computer's notification centre on its own doesn't count
// as closed.
// ======================================================

export function showLinkedNotification(
    title: string,
    options: NotificationOptions,
    onDismissed: () => void,
): () => void
{
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return () => {};
    let byApp = false;
    let clicked = false;
    const note = new Notification(title, options);
    note.onclick = () => { clicked = true; window.focus(); };
    note.onclose = () => { if (!byApp && !clicked) onDismissed(); };
    return () => { byApp = true; note.close(); };
}
