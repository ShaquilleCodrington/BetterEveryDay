// ======================================================
// openGroups.ts                 (added 2026-12-11)
// ------------------------------------------------------
// Open groups (Shaq): a group can have a public page in
// the Community's "Open groups" directory, README-style:
// logo, name, field, tagline, About, a few links and its
// upcoming public meetings. Anyone signed in can join
// right away, at the group's lowest tier (which can't
// see money). The owner can remove people, and someone
// removed can't join again until the owner lets them.
//
//   publicGroups/{businessId}        the public page
//   businesses/{id}/blocked/{uid}    removed from an open
//                                    group
//
// Only the owner writes the public page (firestore.rules),
// from their own copy of the group (pushBusiness).
// ======================================================

import { collection, doc, getDoc, getDocs, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import type { WriteBatch } from "firebase/firestore";
import { database } from "../../Services/firebase/config";
import { can } from "./roles";
import type { BusinessTier } from "./roles";
import type { BlockedPerson, BusinessData, PublicProfile } from "./types";
import type { FormatSpan } from "../notes/types";

// What the directory and the group's page show.
export interface OpenGroupCard {
    id: string;
    name: string;
    color: string | null;
    field: string;
    tagline: string;
    about: string;
    aboutSpans: FormatSpan[];
    logo: string | null;
    links: { label: string; url: string }[];
    memberCount: number;
    meetings: { title: string; date: string; start: string; minutes: number }[];
    joinTierId: string;
    open: boolean;
}

const publicRef = (id: string) => doc(database, "publicGroups", id);
const blockedRef = (id: string, uid: string) => doc(database, "businesses", id, "blocked", uid);

// The lowest tier (largest rank number): where new people join.
export function lowestTier(tiers: BusinessTier[]): BusinessTier {
    return [...tiers].sort((a, b) => b.rank - a.rank)[0];
}

// A tier people may join at by themselves: it can't see money or
// change the team (the rules check the same).
export function safeJoinTier(tier: BusinessTier | undefined): boolean {
    if (!tier) return false;
    return !can(tier, "payroll", "view") && !can(tier, "bills", "view")
        && !can(tier, "budget", "view") && !can(tier, "invoices", "view")
        && !can(tier, "team", "edit");
}

export function blankProfile(business: BusinessData): PublicProfile {
    return {
        open: false,
        field: "",
        tagline: "",
        about: "",
        logo: null,
        links: [],
        joinTierId: lowestTier(business.tiers).id,
    };
}

// The public page as the owner's copy says it should be.
export function cardFor(business: BusinessData): Omit<OpenGroupCard, "id"> | null {
    const profile = business.publicProfile;
    if (!profile) return null;
    const today = new Date().toISOString().slice(0, 10);
    return {
        name: business.name,
        color: business.color ?? null,
        field: profile.field.trim(),
        tagline: profile.tagline.trim(),
        about: profile.about,
        aboutSpans: profile.aboutSpans ?? [],
        logo: profile.logo,
        links: profile.links.filter((link) => link.url.trim()).slice(0, 6),
        memberCount: business.employees.filter((e) => e.uid).length,
        // Only meetings for everyone, marked for the public page, still ahead.
        meetings: (business.meetings ?? [])
            .filter((m) => m.onPublicPage && m.teamId == null && m.seenBy == null && m.date >= today)
            .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
            .slice(0, 5)
            .map(({ title, date, start, minutes }) => ({ title, date, start, minutes })),
        joinTierId: profile.joinTierId,
        open: profile.open,
    };
}

// Called from pushBusiness for the owner: writes the public page when
// it changed, and the removed-people list.
export function writePublicParts(batch: WriteBatch, before: BusinessData | null, after: BusinessData, ownerUid: string): void {
    const was = before ? cardFor(before) : null;
    const now = cardFor(after);
    if (now && JSON.stringify(was) !== JSON.stringify(now)) {
        batch.set(publicRef(after.id), { ...now, ownerUid, updatedAt: serverTimestamp() });
    }
    const oldBlocked = new Map((before?.blocked ?? []).map((p) => [p.uid, p]));
    for (const person of after.blocked ?? []) {
        if (!oldBlocked.has(person.uid)) batch.set(blockedRef(after.id, person.uid), { name: person.name });
        oldBlocked.delete(person.uid);
    }
    for (const gone of oldBlocked.keys()) batch.delete(blockedRef(after.id, gone));
}

// The owner's copy, read back on another device.
export async function readOwnPublicParts(id: string): Promise<{ publicProfile?: PublicProfile; blocked: BlockedPerson[]; memberCount?: number }> {
    try {
        const [card, blocked] = await Promise.all([
            getDoc(publicRef(id)),
            getDocs(collection(database, "businesses", id, "blocked")),
        ]);
        const data = card.exists() ? card.data() as OpenGroupCard : null;
        return {
            publicProfile: data ? {
                open: data.open, field: data.field, tagline: data.tagline, about: data.about, aboutSpans: data.aboutSpans ?? [],
                logo: data.logo, links: data.links ?? [], joinTierId: data.joinTierId,
            } : undefined,
            blocked: blocked.docs.map((d) => ({ uid: d.id, name: (d.data().name as string) ?? "" })),
            memberCount: data?.memberCount,
        };
    } catch {
        return { blocked: [] };
    }
}

// ── The directory ───────────────────────────────────────────────────────
export async function listOpenGroups(): Promise<OpenGroupCard[]> {
    const snap = await getDocs(query(collection(database, "publicGroups"), where("open", "==", true)));
    return snap.docs
        .map((d) => ({ ...(d.data() as Omit<OpenGroupCard, "id">), id: d.id }))
        .sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name));
}

export async function readOpenGroup(id: string): Promise<OpenGroupCard | null> {
    try {
        const snap = await getDoc(publicRef(id));
        return snap.exists() && snap.data().open ? { ...(snap.data() as Omit<OpenGroupCard, "id">), id } : null;
    } catch {
        return null;
    }
}

// Search the directory by name, field, tagline and About.
export function matchesSearch(group: OpenGroupCard, text: string): boolean {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = `${group.name} ${group.field} ${group.tagline} ${group.about}`.toLowerCase();
    return words.every((word) => hay.includes(word));
}

// ── Joining ─────────────────────────────────────────────────────────────
// Become a member at the join tier, with your own team record (the
// same uid as your profile). The rules allow it only while the group
// is open and you haven't been removed from it.
export async function joinOpenGroup(group: OpenGroupCard, me: { uid: string; name: string; email: string }): Promise<void> {
    const batch = writeBatch(database);
    batch.set(doc(database, "businesses", group.id, "members", me.uid), {
        uid: me.uid,
        tierId: group.joinTierId,
        employeeId: me.uid,
        openJoin: true,
    });
    batch.set(doc(database, "businesses", group.id, "employees", me.uid), {
        name: me.name || me.email.split("@")[0] || "New member",
        email: me.email,
        uid: me.uid,
        tierId: group.joinTierId,
        onPayroll: false,
        teamIds: [],
    });
    await batch.commit();
}

// ── Logos ───────────────────────────────────────────────────────────────
// Shrinks a picture to fit 256 x 256 on this device and returns it as a
// small data: URL (about 10-40 KB), so it can live in the public page
// itself instead of file storage (no paid Firebase Storage needed).
export async function shrinkLogo(file: File, size = 256): Promise<string> {
    const url = URL.createObjectURL(file);
    try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("That file isn't a picture."));
            img.src = url;
        });
        // Fits inside a 256 x 256 square, shape kept (a wide logo stays
        // wide), never made bigger than it was.
        const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Couldn't read the picture.");
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, width, height);
        // WebP keeps see-through parts and stays small; JPEG if the
        // browser can't make WebP. Smaller again if it's still big.
        let out = canvas.toDataURL("image/webp", 0.9);
        if (!out.startsWith("data:image/webp")) out = canvas.toDataURL("image/png");
        if (out.length > 90000) out = canvas.toDataURL("image/webp", 0.7);
        if (out.length > 90000) out = canvas.toDataURL("image/jpeg", 0.7);
        return out;
    } finally {
        URL.revokeObjectURL(url);
    }
}

// ── Links ───────────────────────────────────────────────────────────────
// Which site a link goes to, for its logo (BrandIcon.tsx).
export type LinkKind = "youtube" | "instagram" | "tiktok" | "whatsapp" | "discord" | "linkedin"
    | "x" | "facebook" | "github" | "email" | "web";

export function linkKind(url: string): LinkKind {
    if (/^mailto:/i.test(url.trim())) return "email";
    const host = (() => {
        try { return new URL(url.includes("://") ? url : `https://${url}`).hostname.replace(/^www\./, ""); }
        catch { return ""; }
    })();
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "youtube";
    if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
    if (/(^|\.)tiktok\.com$/.test(host)) return "tiktok";
    if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return "whatsapp";
    if (/(^|\.)(discord\.gg|discord\.com)$/.test(host)) return "discord";
    if (/(^|\.)linkedin\.com$/.test(host)) return "linkedin";
    if (/(^|\.)(x\.com|twitter\.com)$/.test(host)) return "x";
    if (/(^|\.)(facebook\.com|fb\.com)$/.test(host)) return "facebook";
    if (/(^|\.)github\.com$/.test(host)) return "github";
    return "web";
}

export function safeUrl(url: string): string | null {
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (/^mailto:/i.test(trimmed)) return trimmed;
    const full = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try { return new URL(full).protocol.startsWith("http") ? full : null; } catch { return null; }
}
