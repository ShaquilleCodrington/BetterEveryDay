// ======================================================
// invoiceLogo.ts               (added 2026-12-04)
// ------------------------------------------------------
// Business logos for invoices.
//
// The invoice keeps only the logo's id (InvoiceData.logoId).
// The picture is stored here, in the browser's own database
// on this device (IndexedDB), not in the invoice: invoices
// are saved and synced often, and a picture would make
// every save and sync much bigger. The picture is read only
// when its invoice is open (or exported), never for the
// invoice list.
//
// On upload the picture is shrunk to at most 800 × 400
// (never stretched; its shape is kept) and saved as PNG,
// or JPEG for photos, which both the preview and the PDF
// can show. SVG logos are drawn into a PNG the same way.
// ======================================================

import { useEffect, useState } from "react";

const DATABASE = "bettereveryday-invoice";
const STORE = "logos";

const MAX_WIDTH = 800;
const MAX_HEIGHT = 400;

export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml";

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function withStore<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
    const database = await openDatabase();

    try {
        return await new Promise<T>((resolve, reject) => {
            const request = run(database.transaction(STORE, mode).objectStore(STORE));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    } finally {
        database.close();
    }
}

// The logo as a data URL, or null if it isn't on this device.
export async function loadLogo(logoId: string): Promise<string | null> {
    try {
        const value = await withStore<unknown>("readonly", (store) => store.get(logoId));
        return typeof value === "string" ? value : null;
    } catch {
        return null;
    }
}

export async function deleteLogo(logoId: string): Promise<void> {
    try {
        await withStore("readwrite", (store) => store.delete(logoId));
    } catch {
        // Nothing to clean up.
    }
}

// Reads the chosen file, shrinks it to fit 800 × 400 (shape kept) and
// stores it. Returns the new logo's id, or an error message for the
// user (not a picture, or a picture the browser can't read).
export async function saveLogoFile(
    file: File,
): Promise<{ ok: true; logoId: string } | { ok: false; message: string }> {
    if (!LOGO_ACCEPT.split(",").includes(file.type)) {
        return { ok: false, message: "Choose a PNG, JPEG, WebP or SVG picture." };
    }

    let dataUrl: string;

    try {
        dataUrl = await shrinkImage(file);
    } catch {
        return { ok: false, message: "That picture couldn't be read. Try another file." };
    }

    const logoId = crypto.randomUUID();

    try {
        await withStore("readwrite", (store) => store.put(dataUrl, logoId));
    } catch {
        return { ok: false, message: "The logo couldn't be saved on this device." };
    }

    return { ok: true, logoId };
}

async function shrinkImage(file: File): Promise<string> {
    const url = URL.createObjectURL(file);

    try {
        const image = new Image();
        image.src = url;
        await image.decode();

        // SVGs without a size report 0; give them the largest size.
        const width = image.naturalWidth || MAX_WIDTH;
        const height = image.naturalHeight || MAX_HEIGHT;
        const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));

        const context = canvas.getContext("2d");
        if (!context) throw new Error("No canvas");

        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        // Photos stay JPEG (smaller); everything else keeps its
        // transparency as PNG.
        return file.type === "image/jpeg"
            ? canvas.toDataURL("image/jpeg", 0.9)
            : canvas.toDataURL("image/png");
    } finally {
        URL.revokeObjectURL(url);
    }
}

// The open invoice's logo, loaded when its id changes: the picture,
// null when there is none or it isn't on this device, undefined while
// it's loading.
export function useInvoiceLogo(logoId: string | undefined): string | null | undefined {
    const [logo, setLogo] = useState<{ id: string; url: string | null } | null>(null);

    useEffect(() => {
        if (!logoId) return;

        let current = true;
        loadLogo(logoId).then((url) => {
            if (current) setLogo({ id: logoId, url });
        });

        return () => {
            current = false;
        };
    }, [logoId]);

    if (!logoId) return null;
    return logo?.id === logoId ? logo.url : undefined;
}
