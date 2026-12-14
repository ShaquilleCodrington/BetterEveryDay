// ======================================================
// businessCloud.ts              (added 2026-12-09)
// ------------------------------------------------------
// A business in Firestore, so everyone on the team works
// on the same one. The device keeps its copy
// (businessStorage.ts) and this keeps the cloud in step.
//
// The business is split by who may see what, because
// Firestore rules allow or refuse whole documents:
//
//   businesses/{id}                name, owner, colour, tiers
//   businesses/{id}/members/{uid}  your tier (the link to
//                                  your profile: same uid)
//   businesses/{id}/employees/{e}  name, email, tier, uid
//   businesses/{id}/payroll/{e}    pay, kept apart so only
//                                  payroll access reads it
//   businesses/{id}/bills/{b}      one document per bill
//   businesses/{id}/money/plan     budget lines, money on
//                                  hand, monthly money in
//   businesses/{id}/invites/{key}  people asked to join
//   usernames/{handle}             a username's owner
//
// The tier rules live in firestore.rules (business part);
// what this file writes is only what your tier may write,
// so the rules and the app agree.
// ======================================================

import {
    collection,
    CollectionReference,
    collectionGroup,
    DocumentReference,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    query,
    runTransaction,
    serverTimestamp,
    setDoc,
    where,
    writeBatch,
} from "firebase/firestore";
import { auth, database } from "../../Services/firebase/config";
import { can } from "./roles";
import type { BusinessTier } from "./roles";
import type { Bill, BusinessData, Employee, Meeting } from "./types";
import type { InvoiceData } from "../invoice/types";
import { readOwnPublicParts, writePublicParts } from "./openGroups";

const businessRef = (id: string) => doc(database, "businesses", id);
const part = (id: string, name: string) => collection(database, "businesses", id, name);

// Tiers are stored keyed by id so the rules can look one up directly.
type StoredTiers = Record<string, Omit<BusinessTier, "id">>;

function tiersToStore(tiers: BusinessTier[]): StoredTiers {
    return Object.fromEntries(tiers.map(({ id, ...rest }) => [id, rest]));
}

function tiersFromStore(stored: StoredTiers | undefined): BusinessTier[] {
    return Object.entries(stored ?? {})
        .map(([id, rest]) => ({ id, ...rest }))
        .sort((a, b) => a.rank - b.rank);
}

function isDenied(error: unknown): boolean {
    return (error as { code?: string })?.code === "permission-denied";
}

// Reads a part the tier may not be allowed to see; refused = empty.
async function readPart<T>(load: () => Promise<T>, empty: T): Promise<T> {
    try {
        return await load();
    } catch (error) {
        if (isDenied(error)) return empty;
        throw error;
    }
}

// ── Meetings by tier (2026-12-11) ───────────────────────────────────────
// Stored with maxRank: the lowest tier (highest number) that sees it.
// EVERYONE_RANK = everyone. The owner reads all of them.
const EVERYONE_RANK = 999;

async function myRankIn(id: string, data: { ownerUid?: string; tiers?: StoredTiers }): Promise<number | null> {
    const uid = auth.currentUser?.uid;
    if (!uid) return EVERYONE_RANK;
    if (data.ownerUid === uid) return null;
    const member = await getDoc(doc(database, "businesses", id, "members", uid));
    const tierId = member.exists() ? (member.data().tierId as string) : "";
    return data.tiers?.[tierId]?.rank ?? EVERYONE_RANK;
}

function meetingsQuery(id: string, rank: number | null) {
    return rank === null ? part(id, "meetings") : query(part(id, "meetings"), where("maxRank", ">=", rank));
}

function meetingFromStore(id: string, data: Record<string, unknown>): Meeting {
    const { maxRank, ...rest } = data as { maxRank?: number } & Record<string, unknown>;
    return { id, ...rest, seenBy: maxRank == null || maxRank >= EVERYONE_RANK ? null : maxRank } as Meeting;
}

// ── Reading ─────────────────────────────────────────────────────────────
// Everything this person may see, put back together as one BusinessData.
export async function pullBusiness(id: string): Promise<BusinessData | null> {
    const core = await getDoc(businessRef(id));
    if (!core.exists()) return null;
    const data = core.data();

    const employees = await readPart(async () => {
        const snap = await getDocs(part(id, "employees"));
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Omit<Employee, "payCents" | "frequency" | "firstPayDate">);
    }, []);

    const pay = await readPart(async () => {
        const snap = await getDocs(part(id, "payroll"));
        return new Map(snap.docs.map((d) => [d.id, d.data() as Pick<Employee, "payCents" | "frequency" | "firstPayDate">]));
    }, new Map());

    const bills = await readPart(async () => {
        const snap = await getDocs(part(id, "bills"));
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Bill);
    }, []);

    // 2026-12-10: meetings. 2026-12-11: only the ones your tier may see
    // (the rules refuse a read that could include others).
    const meetings = await readPart(async () => {
        const rank = await myRankIn(id, data);
        const snap = await getDocs(meetingsQuery(id, rank));
        return snap.docs.map((d) => meetingFromStore(d.id, d.data()));
    }, []);

    const plan = await readPart(async () => {
        const snap = await getDoc(doc(database, "businesses", id, "money", "plan"));
        return snap.exists() ? snap.data() : {};
    }, {} as Record<string, unknown>);

    // 2026-12-11: the owner's public page and removed people (open groups).
    const isMine = !!auth.currentUser && data.ownerUid === auth.currentUser.uid;
    const open = isMine ? await readOwnPublicParts(id) : null;
    if (open?.publicProfile) {
        // New people join without the owner's app open, so the member
        // count on the public page is brought up to date here.
        const count = employees.filter((e) => e.uid).length;
        if (open.memberCount !== count) {
            void setDoc(doc(database, "publicGroups", id), { memberCount: count }, { merge: true }).catch(() => {});
        }
    }

    return {
        id,
        name: data.name ?? "",
        ownerUid: data.ownerUid ?? null,
        color: data.color,
        tiers: tiersFromStore(data.tiers),
        kind: data.kind ?? undefined,
        features: data.features ?? undefined,
        teams: data.teams ?? [],
        deletedAt: data.deletedAt ?? null,
        meetings,
        employees: employees.map((employee) => ({
            payCents: 0,
            frequency: "biweekly",
            firstPayDate: new Date().toISOString().slice(0, 10),
            ...employee,
            ...(pay.get(employee.id) ?? {}),
        })),
        bills,
        budget: (plan.budget as BusinessData["budget"]) ?? [],
        cash: plan.cash as BusinessData["cash"],
        income: (plan.income as BusinessData["income"]) ?? [],
        ...(open ? { publicProfile: open.publicProfile, blocked: open.blocked } : {}),
    };
}

// ── Writing ─────────────────────────────────────────────────────────────
// Writes the changes from `before` to `after` that this tier may make.
// The rules would refuse anything else anyway; skipping it here keeps a
// refused write from failing the whole batch.
export async function pushBusiness(
    before: BusinessData | null,
    after: BusinessData,
    tier: BusinessTier | null,
    myUid: string
): Promise<void> {
    const id = after.id;
    const batch = writeBatch(database);
    const isOwner = after.ownerUid === myUid;
    const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

    // The business itself: name, colour, tiers. Owner and top tier only.
    if (isOwner || tier?.rank === 1) {
        if (!before || changed(
            [before.name, before.color, before.tiers, before.kind, before.features, before.teams, before.deletedAt],
            [after.name, after.color, after.tiers, after.kind, after.features, after.teams, after.deletedAt]
        )) {
            batch.set(businessRef(id), {
                name: after.name,
                ownerUid: after.ownerUid,
                color: after.color ?? null,
                tiers: tiersToStore(after.tiers),
                kind: after.kind ?? "company",
                features: after.features ?? {},
                teams: after.teams ?? [],
                // 2026-12-12 (round 9): only the owner deletes or recovers.
                ...(isOwner ? { deletedAt: after.deletedAt ?? null } : {}),
                updatedAt: serverTimestamp(),
            }, { merge: true });
        }
    }

    // People: the team part and the pay part are separate documents.
    const canTeam = isOwner || can(tier, "team", "edit");
    const canPay = isOwner || can(tier, "payroll", "edit");
    const oldPeople = new Map((before?.employees ?? []).map((e) => [e.id, e]));
    for (const employee of after.employees) {
        const old = oldPeople.get(employee.id);
        const { id: employeeId, payCents, frequency, firstPayDate, ...team } = employee;
        if (canTeam && (!old || changed(team, { ...old, id: undefined, payCents: undefined, frequency: undefined, firstPayDate: undefined }))) {
            batch.set(doc(part(id, "employees"), employeeId), team);
        }
        if (canPay && (!old || changed([payCents, frequency, firstPayDate], [old.payCents, old.frequency, old.firstPayDate]))) {
            batch.set(doc(part(id, "payroll"), employeeId), { payCents, frequency, firstPayDate });
        }
        oldPeople.delete(employee.id);
    }
    if (canTeam) {
        for (const [gone, old] of oldPeople) {
            batch.delete(doc(part(id, "employees"), gone));
            if (canPay) batch.delete(doc(part(id, "payroll"), gone));
            // Removed after joining: their access goes with them.
            if (old.uid && old.uid !== after.ownerUid) batch.delete(doc(part(id, "members"), old.uid));
        }
        // Moved to another tier after joining: the rules read the tier from
        // the member document, so it moves too.
        for (const employee of after.employees) {
            const old = before?.employees.find((e) => e.id === employee.id);
            if (old && employee.uid && old.uid === employee.uid && old.tierId !== employee.tierId && employee.uid !== after.ownerUid) {
                batch.update(doc(part(id, "members"), employee.uid), { tierId: employee.tierId });
            }
        }
    }

    // Bills: "add only" may create new ones; edit may change and delete.
    const canAddBills = isOwner || can(tier, "bills", "add");
    const canEditBills = isOwner || can(tier, "bills", "edit");
    const oldBills = new Map((before?.bills ?? []).map((b) => [b.id, b]));
    for (const bill of after.bills) {
        const old = oldBills.get(bill.id);
        const { id: billId, ...fields } = bill;
        if (!old ? canAddBills : canEditBills && changed(old, bill)) {
            batch.set(doc(part(id, "bills"), billId), fields);
        }
        oldBills.delete(bill.id);
    }
    if (canEditBills) {
        for (const gone of oldBills.keys()) batch.delete(doc(part(id, "bills"), gone));
    }

    // 2026-12-10: meetings. Anyone in it may plan one; the person who made
    // it, the owner and team editors may change or cancel it (the rules
    // check the same).
    const canTeamEdit = isOwner || can(tier, "team", "edit");
    const oldMeetings = new Map((before?.meetings ?? []).map((m) => [m.id, m]));
    for (const meeting of after.meetings ?? []) {
        const old = oldMeetings.get(meeting.id);
        const { id: meetingId, seenBy, ...rest } = meeting;
        const fields = { ...rest, maxRank: seenBy ?? EVERYONE_RANK };
        const mine = meeting.createdBy === myUid;
        if (!old ? mine : (mine || canTeamEdit) && changed(old, meeting)) {
            batch.set(doc(part(id, "meetings"), meetingId), fields);
        }
        oldMeetings.delete(meeting.id);
    }
    for (const [gone, old] of oldMeetings) {
        if (old.createdBy === myUid || canTeamEdit) batch.delete(doc(part(id, "meetings"), gone));
    }

    // The money plan: budget lines, money on hand, monthly money in.
    // "Add only" adds budget lines through addBudgetLine below instead,
    // because the plan is one document they can't read.
    if (isOwner || can(tier, "budget", "edit")) {
        if (!before || changed(
            [before.budget, before.cash, before.income],
            [after.budget, after.cash, after.income]
        )) {
            batch.set(doc(database, "businesses", id, "money", "plan"), {
                budget: after.budget,
                cash: after.cash ?? null,
                income: after.income ?? [],
            });
        }
    }

    // 2026-12-11: the public page of an open group, and removed people.
    if (isOwner) writePublicParts(batch, before, after, myUid);

    await batch.commit();
}

// First upload of a business made on this device before signing in.
export async function createBusinessInCloud(business: BusinessData, myUid: string): Promise<BusinessData> {
    const top = [...business.tiers].sort((a, b) => a.rank - b.rank)[0];
    const owner = business.employees.find((e) => e.uid === myUid)
        ?? business.employees.find((e) => e.tierId === top.id && !e.uid);
    // Your own team record carries your uid and sign-in email: the same person everywhere.
    const owned: BusinessData = {
        ...business,
        ownerUid: myUid,
        employees: business.employees.map((e) => (e.id === owner?.id
            ? { ...e, uid: myUid, email: e.email || auth.currentUser?.email || "" }
            : e)),
    };
    // The business document and your membership first, so the rules
    // know you before the rest is written.
    const batch = writeBatch(database);
    batch.set(businessRef(business.id), {
        name: owned.name,
        ownerUid: myUid,
        color: owned.color ?? null,
        tiers: tiersToStore(owned.tiers),
        kind: owned.kind ?? "company",
        features: owned.features ?? {},
        teams: owned.teams ?? [],
        updatedAt: serverTimestamp(),
    });
    batch.set(doc(part(business.id, "members"), myUid), {
        uid: myUid,
        tierId: top.id,
        employeeId: owner?.id ?? null,
    });
    await batch.commit();
    await pushBusiness(null, owned, top, myUid);
    return owned;
}

// ── Invites ─────────────────────────────────────────────────────────────
export interface Invite {
    key: string;
    businessId: string;
    businessName: string;
    tierId: string;
    tierName: string;
    employeeId: string;
    // 2026-12-09: the name the business knows them by, used to fill in an
    // empty profile name when they join.
    name?: string;
    email: string | null;
    uid: string | null;
}

// An invite is keyed by the email (lower case) or, when invited by
// username, by the person's uid.
export function inviteKey(email: string | null, uid: string | null): string {
    return uid ? `uid:${uid}` : `email:${(email ?? "").trim().toLowerCase()}`;
}

export async function createInvite(
    business: BusinessData,
    employee: Employee,
    invitedBy: string,
    inviteeUid: string | null
): Promise<string> {
    const tier = business.tiers.find((t) => t.id === employee.tierId);
    const key = inviteKey(employee.email || null, inviteeUid);
    await setDoc(doc(part(business.id, "invites"), key), {
        businessId: business.id,
        businessName: business.name,
        tierId: employee.tierId,
        tierName: tier?.name ?? "",
        employeeId: employee.id,
        name: employee.name,
        email: employee.email ? employee.email.trim().toLowerCase() : null,
        uid: inviteeUid,
        invitedBy,
        createdAt: serverTimestamp(),
    });
    return key;
}

// Invites waiting for this person, by their email and by their uid.
export async function findMyInvites(email: string | null, uid: string): Promise<Invite[]> {
    const found: Invite[] = [];
    const queries = [where("uid", "==", uid)];
    if (email) queries.push(where("email", "==", email.toLowerCase()));
    for (const condition of queries) {
        const snap = await getDocs(query(collectionGroup(database, "invites"), condition));
        for (const d of snap.docs) {
            if (!found.some((f) => f.key === d.id && f.businessId === d.data().businessId)) {
                found.push({ key: d.id, ...(d.data() as Omit<Invite, "key">) });
            }
        }
    }
    return found;
}

// Joining: become a member at the invited tier, put your uid on your
// employee record (the same person as your profile), and clear the invite.
// The rules only allow this when the invite is addressed to you.
export async function acceptInvite(invite: Invite, myUid: string): Promise<void> {
    await runTransaction(database, async (tx) => {
        const inviteRef = doc(part(invite.businessId, "invites"), invite.key);
        const snap = await tx.get(inviteRef);
        if (!snap.exists()) throw new Error("This invite is no longer open.");
        tx.set(doc(part(invite.businessId, "members"), myUid), {
            uid: myUid,
            tierId: invite.tierId,
            employeeId: invite.employeeId,
            inviteKey: invite.key,
        });
        tx.update(doc(part(invite.businessId, "employees"), invite.employeeId), { uid: myUid });
        tx.delete(inviteRef);
    });
}

export async function declineInvite(invite: Invite): Promise<void> {
    await deleteDoc(doc(part(invite.businessId, "invites"), invite.key));
}

// ── Invoices ────────────────────────────────────────────────────────────
// 2026-12-09: a business's invoices live with the business, so every
// device and every teammate with access sees the same ones.
export async function pullInvoices(businessId: string): Promise<InvoiceData[] | null> {
    try {
        const snap = await getDocs(part(businessId, "invoices"));
        return snap.docs.map((d) => ({ ...(d.data() as InvoiceData), id: d.id }));
    } catch {
        return null; // this tier can't read invoices
    }
}

export async function pushInvoice(businessId: string, invoice: InvoiceData): Promise<void> {
    // Firestore refuses undefined values; JSON drops them.
    await setDoc(doc(part(businessId, "invoices"), invoice.id), JSON.parse(JSON.stringify(invoice)));
}

export async function deleteInvoiceInCloud(businessId: string, invoiceId: string): Promise<void> {
    await deleteDoc(doc(part(businessId, "invoices"), invoiceId));
}

// ── Live updates ────────────────────────────────────────────────────────
// Tells you when a teammate changes something you can see, so your copy
// doesn't sit stale until the next sign-in. Parts this tier can't read
// just stay quiet. Your own writes (still pending) are skipped.
export function watchBusiness(businessId: string, onRemoteChange: () => void): () => void {
    const stops: (() => void)[] = [];
    const handle = () => {
        let first = true;
        return {
            next: (snap: { metadata: { hasPendingWrites: boolean } }) => {
                if (first) { first = false; return; }
                if (!snap.metadata.hasPendingWrites) onRemoteChange();
            },
            error: () => { /* not allowed for this tier */ },
        };
    };
    const listen = (ref: DocumentReference | CollectionReference) => {
        const h = handle();
        stops.push(ref instanceof DocumentReference
            ? onSnapshot(ref, h.next, h.error)
            : onSnapshot(ref, h.next, h.error));
    };
    listen(businessRef(businessId));
    listen(doc(database, "businesses", businessId, "money", "plan"));
    for (const name of ["employees", "payroll", "bills", "invoices", "members", "budgetRequests"]) listen(part(businessId, name));
    // 2026-12-11: meetings by tier, so the listen matches what the rules allow.
    let stopped = false;
    void getDoc(businessRef(businessId)).then(async (core) => {
        if (stopped || !core.exists()) return;
        const rank = await myRankIn(businessId, core.data());
        if (stopped) return;
        const h = handle();
        stops.push(onSnapshot(meetingsQuery(businessId, rank), h.next, h.error));
    }).catch(() => { /* offline or not allowed */ });
    return () => { stopped = true; stops.forEach((stop) => stop()); };
}

// Usernames and finding people moved to Data/personStorage.ts (2026-12-09).

// "Add only" for the budget: a new expense line, written as a small
// request document the owner's copy folds into the plan.
export async function addBudgetRequest(businessId: string, line: { id: string; name: string; monthlyCents: number; category: string }, uid: string): Promise<void> {
    await setDoc(doc(part(businessId, "budgetRequests"), line.id), { ...line, from: uid, createdAt: serverTimestamp() });
}

// Your tier in a business, from your member document.
export async function readMyMembership(businessId: string, uid: string): Promise<{ tierId: string; employeeId: string | null } | null> {
    const snap = await getDoc(doc(part(businessId, "members"), uid));
    return snap.exists() ? (snap.data() as { tierId: string; employeeId: string | null }) : null;
}

// 2026-12-09: for the Teams page. The name and colour of a business you
// belong to, and the invites it has out that nobody has answered yet.
export async function readBusinessCard(id: string): Promise<{ id: string; name: string; color?: string; ownerUid: string | null; deletedAt: string | null } | null> {
    try {
        const snap = await getDoc(businessRef(id));
        if (!snap.exists()) return null;
        const data = snap.data();
        return { id, name: data.name ?? "", color: data.color ?? undefined, ownerUid: data.ownerUid ?? null, deletedAt: data.deletedAt ?? null };
    } catch {
        return null;
    }
}

export async function listSentInvites(businessId: string): Promise<Invite[]> {
    try {
        const snap = await getDocs(part(businessId, "invites"));
        return snap.docs.map((d) => ({ ...(d.data() as Omit<Invite, "key">), key: d.id }));
    } catch {
        return []; // this tier can't see the team's invites
    }
}

// Every business you belong to, so signing in on a new device finds
// your business without anything stored on that device.
export async function findMyBusinessIds(uid: string): Promise<string[]> {
    const snap = await getDocs(query(collectionGroup(database, "members"), where("uid", "==", uid)));
    return snap.docs.map((d) => d.ref.parent.parent?.id).filter((id): id is string => !!id);
}

// Budget lines handed in by "add only" tiers, for someone who can edit
// the plan to fold in. Refused (not allowed to read) = none.
export async function takeBudgetRequests(businessId: string): Promise<BusinessData["budget"]> {
    return readPart(async () => {
        const snap = await getDocs(part(businessId, "budgetRequests"));
        const lines = snap.docs.map((d) => {
            const { name, monthlyCents, category } = d.data();
            return { id: d.id, name, monthlyCents, category };
        });
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
        return lines as BusinessData["budget"];
    }, []);
}
