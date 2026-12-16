// ======================================================
// generalSettings.ts
// ------------------------------------------------------
// Central location for reading and writing General
// settings preferences, mirroring the pattern used by
// notificationSettings.ts -- storage keys, defaults, and
// getters live here so no component touches the
// localStorage key directly.
//
// Storage keys are unchanged from when this lived under
// "Notebook" settings, so existing users keep their saved
// preference (the setting now also covers task deletion,
// not just notebook/page/block deletion).
// ======================================================

export const GENERAL_SETTINGS_KEYS = {
    confirmBeforeDelete: "notebook-confirm-before-delete",
    smoothScroll: "general-smooth-scroll",
    // 2026-12-16 (Shaq, round 17)
    hideToolbarOnScroll: "general-hide-toolbar-on-scroll",
} as const;

// 2026-12-16 (Shaq, round 17): tells the toolbar the setting changed.
export const TOOLBAR_SETTING_EVENT = "bettereveryday:toolbarSetting";

export const GENERAL_SETTINGS_DEFAULTS = {
    // On by default — deleting a block, page, notebook, task, etc. asks first.
    confirmBeforeDelete: "true",
    // On by default — jumping to a section or opening an accordion/dropdown
    // animates instead of snapping instantly into place.
    smoothScroll: "true",
    // 2026-12-16 (Shaq, round 17): off by default. The toolbar stays put.
    hideToolbarOnScroll: "false",
};

export function getHideToolbarOnScroll(): boolean {
    return (
        localStorage.getItem(GENERAL_SETTINGS_KEYS.hideToolbarOnScroll) ??
        GENERAL_SETTINGS_DEFAULTS.hideToolbarOnScroll
    ) === "true";
}

{/* Reads whether delete confirmations are enabled (defaults to on) */}
export function getConfirmBeforeDelete(): boolean {
    return (
        localStorage.getItem(GENERAL_SETTINGS_KEYS.confirmBeforeDelete) ??
        GENERAL_SETTINGS_DEFAULTS.confirmBeforeDelete
    ) === "true";
}

{/* Reads whether smooth scrolling/animated transitions are enabled (defaults to on) */}
export function getSmoothScroll(): boolean {
    return (
        localStorage.getItem(GENERAL_SETTINGS_KEYS.smoothScroll) ??
        GENERAL_SETTINGS_DEFAULTS.smoothScroll
    ) === "true";
}
