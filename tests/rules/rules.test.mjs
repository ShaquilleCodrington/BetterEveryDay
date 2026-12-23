import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { arrayUnion, arrayRemove, serverTimestamp, doc, setDoc, getDoc, getDocs, collection, collectionGroup, query, where, writeBatch, runTransaction, updateDoc, deleteDoc } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-bettereveryday",
  firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 },
});
await env.clearFirestore();
const ctx = (uid, email, verified = true) => env.authenticatedContext(uid, email ? { email, email_verified: verified } : {}).firestore();
const owner = ctx("owner", "owner@x.com"), staff = ctx("staff", "staff@x.com"), mgr = ctx("mgr", "mgr@x.com"),
      stranger = ctx("stranger", "s@x.com"), unverified = ctx("unv", "staff@x.com", false);
const B = "biz1";
const tiers = { t1: { name: "CEO", rank: 1, access: { team: "edit", payroll: "edit", bills: "edit", budget: "edit", invoices: "edit" } },
  t2: { name: "Manager", rank: 2, access: { team: "edit", bills: "add", budget: "add" } },
  t4: { name: "Staff", rank: 4, access: { bills: "add", budget: "add" } } };
let pass = 0, fail = 0;
async function check(name, p, expectOk) {
  try { await (expectOk ? assertSucceeds(p) : assertFails(p)); pass++; console.log("  ok  ", name); }
  catch (e) { fail++; console.log("  FAIL", name, e.message?.slice(0, 160)); }
}
await check("signed in: a business that doesn't exist reads as not found", getDoc(doc(owner, "businesses", B)), true);
await check("signed out: can't even check", getDoc(doc(env.unauthenticatedContext().firestore(), "businesses", B)), false);
// owner creates business + own membership in one batch
let batch = writeBatch(owner);
batch.set(doc(owner, "businesses", B), { name: "Codrington Supply", ownerUid: "owner", tiers, color: "#b48cff" });
batch.set(doc(owner, "businesses", B, "members", "owner"), { uid: "owner", tierId: "t1", employeeId: "e1" });
await check("owner creates business and membership", batch.commit(), true);
await check("someone can't make a business owned by another", setDoc(doc(stranger, "businesses", "biz2"), { ownerUid: "owner", tiers }), false);
await check("owner writes employees", setDoc(doc(owner, "businesses", B, "employees", "e2"), { name: "Sam", email: "staff@x.com", uid: null, tierId: "t4", onPayroll: true }), true);
await setDoc(doc(owner, "businesses", B, "employees", "e3"), { name: "Maya", email: "mgr@x.com", uid: null, tierId: "t2", onPayroll: true });
await check("owner writes payroll", setDoc(doc(owner, "businesses", B, "payroll", "e2"), { payCents: 90000, frequency: "weekly", firstPayDate: "2026-12-07" }), true);
await check("owner writes a bill", setDoc(doc(owner, "businesses", B, "bills", "b1"), { payee: "Parts", amountCents: 100 }), true);
await check("owner writes the money plan", setDoc(doc(owner, "businesses", B, "money", "plan"), { budget: [], cash: null, income: [] }), true);
await check("stranger can't read the business", getDoc(doc(stranger, "businesses", B)), false);
await check("stranger can't read bills", getDocs(collection(stranger, "businesses", B, "bills")), false);
// invites
await check("owner invites staff by email", setDoc(doc(owner, "businesses", B, "invites", "email:staff@x.com"), { businessId: B, businessName: "Codrington Supply", tierId: "t4", tierName: "Staff", employeeId: "e2", email: "staff@x.com", uid: null }), true);
await setDoc(doc(owner, "businesses", B, "invites", "email:mgr@x.com"), { businessId: B, businessName: "Codrington Supply", tierId: "t2", tierName: "Manager", employeeId: "e3", email: "mgr@x.com", uid: null });
await check("staff finds their invite (collection group by email)", getDocs(query(collectionGroup(staff, "invites"), where("email", "==", "staff@x.com"))), true);
await check("stranger can't list someone else's invite", getDocs(query(collectionGroup(stranger, "invites"), where("email", "==", "staff@x.com"))), false);
const accept = (db, uid, key, tierId, emp) => runTransaction(db, async (tx) => {
  const ref = doc(db, "businesses", B, "invites", key);
  await tx.get(ref);
  tx.set(doc(db, "businesses", B, "members", uid), { uid, tierId, employeeId: emp, inviteKey: key });
  tx.update(doc(db, "businesses", B, "employees", emp), { uid });
  tx.delete(ref);
});
await check("unverified email can't accept", accept(unverified, "unv", "email:staff@x.com", "t4", "e2"), false);
await check("stranger can't accept staff's invite", runTransaction(stranger, async (tx) => {
  tx.set(doc(stranger, "businesses", B, "members", "stranger"), { tierId: "t4", employeeId: "e2", inviteKey: "email:staff@x.com" }); }), false);
await check("staff can't accept at a higher tier", runTransaction(staff, async (tx) => {
  tx.set(doc(staff, "businesses", B, "members", "staff"), { tierId: "t1", employeeId: "e2", inviteKey: "email:staff@x.com" }); }), false);
await check("staff accepts their invite", accept(staff, "staff", "email:staff@x.com", "t4", "e2"), true);
await check("manager accepts their invite", accept(mgr, "mgr", "email:mgr@x.com", "t2", "e3"), true);
// staff: add only
await check("staff reads the business name and tiers", getDoc(doc(staff, "businesses", B)), true);
await check("staff (add only) adds a bill", setDoc(doc(staff, "businesses", B, "bills", "b2"), { payee: "FastFreight", amountCents: 23000 }), true);
await check("staff can't read bills", getDocs(collection(staff, "businesses", B, "bills")), false);
await check("staff can't change a bill", setDoc(doc(staff, "businesses", B, "bills", "b1"), { payee: "x", amountCents: 1 }), false);
await check("staff can't read payroll", getDocs(collection(staff, "businesses", B, "payroll")), false);
await check("staff can't read the money plan", getDoc(doc(staff, "businesses", B, "money", "plan")), false);
await check("staff can't write the money plan", setDoc(doc(staff, "businesses", B, "money", "plan"), { budget: [] }), false);
await check("staff hands in a budget line", setDoc(doc(staff, "businesses", B, "budgetRequests", "r1"), { name: "Tape", monthlyCents: 500, category: "supplies", from: "staff" }), true);
await check("staff can't hand one in as someone else", setDoc(doc(staff, "businesses", B, "budgetRequests", "r2"), { name: "x", monthlyCents: 1, category: "other", from: "owner" }), false);
await check("staff can't change tiers", updateDoc(doc(staff, "businesses", B), { tiers: { ...tiers, t4: { ...tiers.t4, access: { payroll: "edit" } } } }), false);
await check("staff can't promote themselves", updateDoc(doc(staff, "businesses", B, "members", "staff"), { tierId: "t1" }), false);
// manager: team edit at rank 2
await check("manager moves staff (lower tier)", updateDoc(doc(mgr, "businesses", B, "members", "staff"), { tierId: "t4" }), true);
await check("manager can't promote staff to their own tier or above", updateDoc(doc(mgr, "businesses", B, "members", "staff"), { tierId: "t2" }), false);
await check("manager can't change the CEO", updateDoc(doc(mgr, "businesses", B, "members", "owner"), { tierId: "t4" }), false);
await check("manager can't read payroll", getDocs(collection(mgr, "businesses", B, "payroll")), false);
await check("owner reads budget requests", getDocs(collection(owner, "businesses", B, "budgetRequests")), true);
await check("owner reads payroll", getDocs(collection(owner, "businesses", B, "payroll")), true);
// meetings (groups)
const M = (db, id) => doc(db, "businesses", B, "meetings", id);
const mt = (by, rank = 999) => ({ title: "Check-in", date: "2026-12-10", start: "18:30", minutes: 60, teamId: null, where: "", notes: "", createdBy: by, maxRank: rank });
await check("staff plans a meeting", setDoc(M(staff, "m1"), mt("staff")), true);
await check("staff can't plan one as someone else", setDoc(M(staff, "m2"), mt("owner")), false);
await check("stranger can't plan a meeting", setDoc(M(stranger, "m3"), mt("stranger")), false);
const MQ = (db, rank) => query(collection(db, "businesses", B, "meetings"), where("maxRank", ">=", rank));
await check("staff reads meetings for their tier", getDocs(MQ(staff, 4)), true);
await check("staff can't read every meeting without the tier filter", getDocs(collection(staff, "businesses", B, "meetings")), false);
await check("stranger can't read meetings", getDocs(collection(stranger, "businesses", B, "meetings")), false);
await check("staff changes their own meeting", updateDoc(M(staff, "m1"), { title: "Weekly check-in" }), true);
await check("staff can't hand their meeting to someone else", updateDoc(M(staff, "m1"), { createdBy: "mgr" }), false);
await setDoc(M(owner, "m4"), mt("owner"));
await check("staff can't change the owner's meeting", updateDoc(M(staff, "m4"), { title: "x" }), false);
await check("staff can't cancel the owner's meeting", deleteDoc(M(staff, "m4")), false);
await check("manager (team edit) changes any meeting", updateDoc(M(mgr, "m1"), { title: "Moved" }), true);
await check("owner cancels any meeting", deleteDoc(M(owner, "m1")), true);
// who sees this: tier cutoff (2026-12-11)
await setDoc(M(owner, "boss"), mt("owner", 2));
await check("manager reads a 'Manager and above' meeting", getDoc(M(mgr, "boss")), true);
await check("staff can't read a 'Manager and above' meeting", getDoc(M(staff, "boss")), false);
await check("manager's tier query includes it", getDocs(MQ(mgr, 2)).then((s) => { if (!s.docs.some((d) => d.id === "boss")) throw new Error("missing"); }), true);
await check("staff can't plan a meeting above their own tier", setDoc(M(staff, "m6"), mt("staff", 2)), false);
await check("staff can't plan a meeting whose tier is not a number", setDoc(M(staff, "m7"), { ...mt("staff"), maxRank: "all" }), false);
await check("manager plans a 'Manager and above' meeting", setDoc(M(mgr, "m8"), mt("mgr", 2)), true);
await check("owner plans a CEO-only meeting", setDoc(M(owner, "m9"), mt("owner", 1)), true);
await check("manager can't read a CEO-only meeting", getDoc(M(mgr, "m9")), false);
await check("staff cancels their own meeting", setDoc(M(staff, "m5"), mt("staff")).then(() => deleteDoc(M(staff, "m5"))), true);
// open groups (2026-12-11)
{
  const G = "grp1";
  const gtiers = { g1: { name: "Organiser", rank: 1, access: { team: "edit", bills: "edit" } },
    g2: { name: "Helper", rank: 2, access: { team: "view", bills: "view" } },
    g9: { name: "Member", rank: 9, access: { team: "view" } } };
  const anon = env.unauthenticatedContext().firestore();
  const joiner = ctx("joiner", "j@x.com"), late = ctx("late", "late@x.com");
  let gb = writeBatch(owner);
  gb.set(doc(owner, "businesses", G), { name: "Job Seekers", ownerUid: "owner", tiers: gtiers, kind: "group" });
  gb.set(doc(owner, "businesses", G, "members", "owner"), { uid: "owner", tierId: "g1", employeeId: "o" });
  await gb.commit();
  await setDoc(doc(owner, "businesses", G, "bills", "x"), { payee: "Room", amountCents: 5000 });
  const page = (over = {}) => ({ name: "Job Seekers", ownerUid: "owner", open: true, field: "Careers", tagline: "Find work together",
    about: "Welcome", aboutSpans: [{ start: 0, end: 7, format: { bold: true, size: 14 } }], logo: null, links: [{ label: "Our WhatsApp", url: "https://wa.me/1" }], memberCount: 1, meetings: [], joinTierId: "g9", color: null, ...over });
  const P = (db) => doc(db, "publicGroups", G);
  await check("open group: a closed page reads as not found before it exists", getDoc(P(stranger)), true);
  await check("open group: stranger can't make the group's public page", setDoc(P(stranger), page({ ownerUid: "stranger" })), false);
  await check("open group: owner can't let people join at a tier that sees bills", setDoc(P(owner), page({ joinTierId: "g2" })), false);
  await check("open group: owner refuses a logo that isn't a picture", setDoc(P(owner), page({ logo: "javascript:alert(1)" })), false);
  await check("open group: owner can't store a giant formatting list", setDoc(P(owner), page({ aboutSpans: Array.from({ length: 600 }, (_, i) => ({ start: i, end: i + 1, format: { bold: true } })) })), false);
  await check("open group: owner refuses a huge logo", setDoc(P(owner), page({ logo: "data:image/webp;base64," + "A".repeat(120000) })), false);
  await check("open group: owner publishes the page (closed for now)", setDoc(P(owner), page({ open: false, logo: "data:image/webp;base64,AAAA" })), true);
  await check("open group: signed out can't read a closed page", getDoc(P(anon)), false);
  const join = (db, uid, over = {}, emp = {}) => { const jb = writeBatch(db);
    jb.set(doc(db, "businesses", G, "members", uid), { uid, tierId: "g9", employeeId: uid, openJoin: true, ...over });
    jb.set(doc(db, "businesses", G, "employees", uid), { name: "J", email: "j@x.com", uid, tierId: over.tierId ?? "g9", onPayroll: false, teamIds: [], ...emp });
    return jb.commit(); };
  await check("open group: can't join while it's closed", join(joiner, "joiner"), false);
  await setDoc(P(owner), page());
  await check("open group: signed out reads the open page", getDoc(P(anon)), true);
  await check("open group: signed out lists the directory", getDocs(query(collection(anon, "publicGroups"), where("open", "==", true))), true);
  await check("open group: can't list closed pages too", getDocs(collection(anon, "publicGroups")), false);
  await check("open group: can't join at a higher tier", join(joiner, "joiner", { tierId: "g2" }), false);
  await check("open group: can't join onto payroll", join(joiner, "joiner", {}, { onPayroll: true }), false);
  await check("open group: can't join as someone else", join(joiner, "late"), false);
  await check("open group: can't join with someone else's employee id", join(joiner, "joiner", { employeeId: "o" }), false);
  await check("open group: joiner joins right away", join(joiner, "joiner"), true);
  await check("open group: joiner reads the group", getDoc(doc(joiner, "businesses", G)), true);
  await check("open group: joiner sees who's in it", getDocs(collection(joiner, "businesses", G, "employees")), true);
  await check("open group: joiner can't see money", getDocs(collection(joiner, "businesses", G, "bills")), false);
  await check("open group: joiner can't change the public page", setDoc(P(joiner), page({ ownerUid: "joiner" })), false);
  await check("open group: joiner can't move themselves up", updateDoc(doc(joiner, "businesses", G, "members", "joiner"), { tierId: "g1" }), false);
  await check("open group: joiner can't see who was removed", getDocs(collection(joiner, "businesses", G, "blocked")), false);
  let rb = writeBatch(owner);
  rb.delete(doc(owner, "businesses", G, "members", "joiner"));
  rb.delete(doc(owner, "businesses", G, "employees", "joiner"));
  rb.set(doc(owner, "businesses", G, "blocked", "joiner"), { name: "J" });
  await check("open group: owner removes someone", rb.commit(), true);
  await check("open group: someone removed can't join again", join(joiner, "joiner"), false);
  await check("open group: someone else still joins", join(late, "late"), true);
  await check("open group: owner lets them back in", deleteDoc(doc(owner, "businesses", G, "blocked", "joiner")), true);
  await check("open group: they can join again", join(joiner, "joiner"), true);
}
// usernames
await check("staff claims a username", setDoc(doc(staff, "usernames", "sam.lee"), { uid: "staff", name: "Sam" }), true);
await check("someone else can't take it", setDoc(doc(mgr, "usernames", "sam.lee"), { uid: "mgr", name: "Maya" }), false);
await check("bad username shape refused", setDoc(doc(mgr, "usernames", "No Spaces!"), { uid: "mgr", name: "Maya" }), false);
await check("owner finds their businesses from a new device", getDocs(query(collectionGroup(owner, "members"), where("uid", "==", "owner"))), true);
await check("staff finds their business from a new device", getDocs(query(collectionGroup(staff, "members"), where("uid", "==", "staff"))), true);
await check("stranger can't list someone else's memberships", getDocs(query(collectionGroup(stranger, "members"), where("uid", "==", "owner"))), false);
await check("member doc must name its own uid", setDoc(doc(stranger, "businesses", B, "members", "stranger"), { uid: "owner", tierId: "t4" }), false);
// invoices
await check("owner saves an invoice", setDoc(doc(owner, "businesses", B, "invoices", "i1"), { invoiceNumber: "INV-1" }), true);
await check("stranger can't read invoices", getDocs(collection(stranger, "businesses", B, "invoices")), false);
// people directory
await check("you write your own person card", setDoc(doc(staff, "people", "staff"), { uid: "staff", name: "Sam", username: "sam.lee" }), true);
await check("you can't write someone else's card", setDoc(doc(mgr, "people", "staff"), { uid: "staff", name: "Hacked" }), false);
await check("anyone signed in can open a card by uid", getDoc(doc(mgr, "people", "staff")), true);
await check("nobody can list all people", getDocs(collection(mgr, "people")), false);
await check("you link your own email", setDoc(doc(staff, "emails", "staff@x.com"), { uid: "staff" }), true);
await check("you can't link an email that isn't yours", setDoc(doc(mgr, "emails", "boss@x.com"), { uid: "mgr" }), false);
await check("you can't point someone's email at you", setDoc(doc(mgr, "emails", "staff@x.com"), { uid: "mgr" }), false);
await check("find someone by exact email", getDoc(doc(mgr, "emails", "staff@x.com")), true);
await check("nobody can list emails", getDocs(collection(mgr, "emails")), false);
await check("nobody can list usernames", getDocs(collection(mgr, "usernames")), false);
await check("signed out can't look people up", getDoc(doc(env.unauthenticatedContext().firestore(), "people", "staff")), false);
// ── personal: snapshots, history, community, feedback ──
const anon = env.unauthenticatedContext().firestore();
await check("you write your own snapshot", setDoc(doc(staff, "users", "staff", "continuity", "current"), { userId: "staff", tasks: [] }), true);
await check("you read your own snapshot", getDoc(doc(staff, "users", "staff", "continuity", "current")), true);
await check("nobody else reads your snapshot", getDoc(doc(mgr, "users", "staff", "continuity", "current")), false);
await check("nobody else writes your snapshot", setDoc(doc(mgr, "users", "staff", "continuity", "current"), { userId: "mgr" }), false);
await check("you write your own sync history", setDoc(doc(staff, "users", "staff", "syncHistory", "2026-12-09"), { userId: "staff" }), true);
await check("you list your own sync history", getDocs(collection(staff, "users", "staff", "syncHistory")), true);
await check("signed out can't read snapshots", getDoc(doc(anon, "users", "staff", "continuity", "current")), false);
await check("you publish your own community page", setDoc(doc(staff, "communityPages", "cp1"), { id: "cp1", userId: "staff", title: "Notes" }), true);
await check("you can't publish as someone else", setDoc(doc(mgr, "communityPages", "cp2"), { id: "cp2", userId: "staff" }), false);
await check("anyone can read community pages", getDocs(collection(anon, "communityPages")), true);
await check("others can't change your community page", setDoc(doc(mgr, "communityPages", "cp1"), { id: "cp1", userId: "mgr" }), false);
await check("others can't delete your community page", deleteDoc(doc(mgr, "communityPages", "cp1")), false);
await check("you can unpublish your own", deleteDoc(doc(staff, "communityNodes", "none")), false);
await setDoc(doc(staff, "communityNodes", "n1"), { id: "n1", userId: "staff", title: "Insurance" });
await check("you can remove your own community node", deleteDoc(doc(staff, "communityNodes", "n1")), true);
await check("you post a comment", setDoc(doc(staff, "feedbackComments", "c1"), { id: "c1", userId: "staff", parentId: null, content: "Hi", posted: true }, { merge: true }), true);
await check("you save a draft", setDoc(doc(staff, "feedbackComments", "d1"), { id: "d1", userId: "staff", parentId: null, content: "draft", posted: false }), true);
await check("everyone reads the posted board", getDocs(query(collection(anon, "feedbackComments"), where("posted", "==", true))), true);
await check("others can't read your draft", getDoc(doc(mgr, "feedbackComments", "d1")), false);
await check("a reply adds itself to the parent", setDoc(doc(mgr, "feedbackComments", "c2"), { id: "c2", userId: "mgr", parentId: "c1", content: "Reply", posted: true }).then(() => updateDoc(doc(mgr, "feedbackComments", "c1"), { childIds: ["c2"] })), true);
await check("others can't edit your comment text", updateDoc(doc(mgr, "feedbackComments", "c1"), { content: "changed" }), false);
await check("you like a comment", setDoc(doc(mgr, "feedbackLikes", "l1"), { id: "l1", userId: "mgr", commentId: "c1" }), true);
await check("you can't remove someone's like", deleteDoc(doc(staff, "feedbackLikes", "l1")), false);
// ── 2026-12-12: shared pages and tasks (Assignment 5 R&D) ─────────────
{
  const S = (db, id) => doc(db, "businesses", B, "shared", id);
  const item = (over) => ({ kind: "task", ownerUid: "staff", ownerName: "Sam", teamId: "", access: "view", title: "Order parts",
    task: { status: "Not Started", checklist: [] }, updatedAt: "2026-12-12T10:00:00Z", updatedBy: "staff", ...over });
  await check("owner puts staff in small team tA", updateDoc(doc(owner, "businesses", B, "employees", "e2"), { teamIds: ["tA"] }), true);
  await check("staff reads their own team record (to know their teams)", getDoc(doc(staff, "businesses", B, "employees", "e2")), true);
  await check("staff still can't read someone else's record", getDoc(doc(staff, "businesses", B, "employees", "e3")), false);
  await check("staff shares a task with everyone (view)", setDoc(S(staff, "s1"), item({})), true);
  await check("staff shares a task with their team tA (edit)", setDoc(S(staff, "s2"), item({ teamId: "tA", access: "edit" })), true);
  await check("staff shares a page with everyone (edit)", setDoc(S(staff, "s3"), item({ kind: "page", access: "edit", task: null, page: { blocks: [{ type: "text", text: "Agenda" }] } })), true);
  await check("manager can't share into a team they're not in", setDoc(S(mgr, "s4"), item({ ownerUid: "mgr", teamId: "tA", updatedBy: "mgr" })), false);
  await check("can't share as someone else", setDoc(S(mgr, "s5"), item({ ownerUid: "staff" })), false);
  await check("can't share with a made-up access level", setDoc(S(staff, "s6"), item({ access: "owner" })), false);
  await check("stranger can't share into the space", setDoc(S(stranger, "s7"), item({ ownerUid: "stranger" })), false);
  await check("manager lists what's shared with everyone", getDocs(query(collection(mgr, "businesses", B, "shared"), where("teamId", "in", [""]))), true);
  await check("manager can't open the tA-only task", getDoc(S(mgr, "s2")), false);
  await check("manager can't list tA's items", getDocs(query(collection(mgr, "businesses", B, "shared"), where("teamId", "in", ["", "tA"]))), false);
  await check("manager can't list everything unfiltered (rules aren't filters)", getDocs(collection(mgr, "businesses", B, "shared")), false);
  await check("staff lists everyone's and tA's items", getDocs(query(collection(staff, "businesses", B, "shared"), where("teamId", "in", ["", "tA"]))), true);
  await check("stranger can't read shared items", getDocs(query(collection(stranger, "businesses", B, "shared"), where("teamId", "in", [""]))), false);
  await check("signed out can't read shared items", getDoc(S(env.unauthenticatedContext().firestore(), "s1")), false);
  await check("the business owner reads everything", getDocs(collection(owner, "businesses", B, "shared")), true);
  await check("manager edits the shared page's text (edit access)", updateDoc(S(mgr, "s3"), { page: { blocks: [{ type: "text", text: "Agenda: parts, shipping" }] }, updatedAt: "2026-12-12T11:00:00Z", updatedBy: "mgr" }), true);
  await check("manager can't edit a view-only task", updateDoc(S(mgr, "s1"), { task: { status: "Completed", checklist: [] }, updatedBy: "mgr" }), false);
  await check("manager can't change who it's shared with", updateDoc(S(mgr, "s3"), { teamId: "tB", updatedBy: "mgr" }), false);
  await check("manager can't make it editable", updateDoc(S(mgr, "s1"), { access: "edit", updatedBy: "mgr" }), false);
  await check("manager can't sign an edit as someone else", updateDoc(S(mgr, "s3"), { page: { blocks: [] }, updatedBy: "staff" }), false);
  await check("owner adds the manager to tA", updateDoc(doc(owner, "businesses", B, "employees", "e3"), { teamIds: ["tA"] }), true);
  await check("now in tA, the manager ticks the shared task", updateDoc(S(mgr, "s2"), { task: { status: "Completed", checklist: [] }, updatedAt: "2026-12-12T12:00:00Z", updatedBy: "mgr" }), true);
  await check("the sharer turns it view-only", updateDoc(S(staff, "s2"), { access: "view" }), true);
  // 2026-12-16 (Shaq): reminders, whole notebooks and folders.
  await check("staff shares a reminder with everyone", setDoc(S(staff, "r1"), item({ kind: "reminder", task: null, reminder: { text: "Mock interviews", day: "2026-12-18", time: "18:00", repeat: "none" } })), true);
  await check("staff shares a notebook with everyone (edit)", setDoc(S(staff, "n1"), item({ kind: "notebook", access: "edit", task: null, book: { sections: [{ title: "Job hunt", pages: [{ title: "Questions", blocks: [] }] }] } })), true);
  await check("staff shares a folder with their team tA", setDoc(S(staff, "f1"), item({ kind: "folder", teamId: "tA", task: null, book: { sections: [] } })), true);
  await check("can't share a made-up kind", setDoc(S(staff, "x1"), item({ kind: "spreadsheet" })), false);
  await check("manager edits the shared notebook's pages (edit access)", updateDoc(S(mgr, "n1"), { book: { sections: [{ title: "Job hunt", pages: [{ title: "Questions", blocks: [{ type: "text", text: "Why us?" }] }] }] }, updatedAt: "2026-12-16T11:00:00Z", updatedBy: "mgr" }), true);
  await check("manager can't change a view-only reminder", updateDoc(S(mgr, "r1"), { reminder: { text: "Moved", day: "2026-12-19", time: "", repeat: "none" }, updatedBy: "mgr" }), false);
  await check("manager can't turn a notebook into a task", updateDoc(S(mgr, "n1"), { kind: "task", updatedBy: "mgr" }), false);
  await check("the sharer can't hand it to someone else", updateDoc(S(staff, "s2"), { ownerUid: "mgr" }), false);
  await check("view-only now: the manager can't tick it back", updateDoc(S(mgr, "s2"), { task: { status: "In Progress", checklist: [] }, updatedBy: "mgr" }), false);
  await setDoc(S(owner, "s8"), item({ ownerUid: "owner", ownerName: "Owner", updatedBy: "owner" }));
  await check("staff can't delete someone else's shared item", deleteDoc(S(staff, "s8")), false);
  await check("the sharer stops sharing (delete)", deleteDoc(S(staff, "s1")), true);
  await check("the business owner can remove any shared item", deleteDoc(S(owner, "s3")), true);
}

// ── 2026-12-13: comments (team comment space + comments on shared items) ──
{
  const C = (db, id) => doc(db, "businesses", B, "comments", id);
  const Q = (db, ...w) => getDocs(query(collection(db, "businesses", B, "comments"), ...w));
  const c = (over) => ({ on: "team", sharedId: "", teamId: "", parentId: null, authorUid: "staff", authorName: "Sam",
    text: "Hi all", createdAt: serverTimestamp(), editedAt: null, ...over });
  // Members now: staff (t4, team tA), mgr (t2 team edit, team tA). s2 = staff's task shared with tA.
  await check("staff writes to everyone", setDoc(C(staff, "k1"), c({})), true);
  await check("staff writes to their team tA", setDoc(C(staff, "k2"), c({ teamId: "tA", text: "tA only" })), true);
  await check("staff can't write to a team they're not in", setDoc(C(staff, "k3"), c({ teamId: "tB" })), false);
  await check("can't write as someone else", setDoc(C(staff, "k4"), c({ authorUid: "mgr" })), false);
  await check("can't pick your own time (server clock only)", setDoc(C(staff, "k5"), c({ createdAt: new Date("2020-01-01") })), false);
  await check("empty comment refused", setDoc(C(staff, "k6"), c({ text: "" })), false);
  await check("very long comment refused", setDoc(C(staff, "k7"), c({ text: "x".repeat(4001) })), false);
  await check("extra fields refused", setDoc(C(staff, "k8"), c({ pinned: true })), false);
  await check("stranger can't write in the space", setDoc(C(stranger, "k9"), c({ authorUid: "stranger" })), false);
  await check("comment on a shared task, same team as the task", setDoc(C(mgr, "k10"), c({ on: "shared", sharedId: "s2", teamId: "tA", authorUid: "mgr", authorName: "Maya", text: "On it" })), true);
  await check("comment on a shared task can't widen its audience", setDoc(C(mgr, "k11"), c({ on: "shared", sharedId: "s2", teamId: "", authorUid: "mgr" })), false);
  await check("comment on a shared item that doesn't exist refused", setDoc(C(mgr, "k12"), c({ on: "shared", sharedId: "nope", authorUid: "mgr" })), false);
  await check("a reply", setDoc(C(mgr, "k13"), c({ parentId: "k1", authorUid: "mgr", authorName: "Maya", text: "Hello!" })), true);
  await check("members read the everyone space", Q(mgr, where("on", "==", "team"), where("teamId", "==", "")), true);
  await check("team members read tA's space", Q(mgr, where("on", "==", "team"), where("teamId", "==", "tA")), true);
  await check("comments on a shared task, read by its team", Q(staff, where("sharedId", "==", "s2"), where("teamId", "==", "tA")), true);
  await check("can't list every comment unfiltered", Q(staff), false);
  await check("stranger can't read comments", Q(stranger, where("on", "==", "team"), where("teamId", "==", "")), false);
  await check("signed out can't read a comment", getDoc(C(env.unauthenticatedContext().firestore(), "k1")), false);
  await check("the space's owner reads every team space", Q(owner, where("on", "==", "team"), where("teamId", "==", "tA")), true);
  await check("you change your own words (server time)", updateDoc(C(staff, "k1"), { text: "Hi everyone", editedAt: serverTimestamp() }), true);
  await check("can't change someone else's words", updateDoc(C(mgr, "k1"), { text: "changed", editedAt: serverTimestamp() }), false);
  await check("can't move your comment to another team", updateDoc(C(staff, "k1"), { teamId: "tA" }), false);
  await check("can't rename the author", updateDoc(C(staff, "k1"), { authorName: "Boss", editedAt: serverTimestamp() }), false);
  // 2026-12-22: likes. Anyone who sees it adds or removes only their own uid.
  await check("mgr likes staff's comment", updateDoc(C(mgr, "k1"), { likes: arrayUnion("mgr") }), true);
  await check("staff likes their own comment too", updateDoc(C(staff, "k1"), { likes: arrayUnion("staff") }), true);
  await check("can't like for someone else", updateDoc(C(mgr, "k1"), { likes: arrayUnion("owner") }), false);
  await check("can't take away someone else's like", updateDoc(C(mgr, "k1"), { likes: arrayRemove("staff") }), false);
  await check("a like can't change the words", updateDoc(C(mgr, "k1"), { likes: arrayRemove("mgr"), text: "changed" }), false);
  await check("mgr takes their like back", updateDoc(C(mgr, "k1"), { likes: arrayRemove("mgr") }), true);
  await check("a stranger can't like it", updateDoc(C(stranger, "k1"), { likes: arrayUnion("stranger") }), false);
  // staff (no team edit) can't remove mgr's comment; mgr (team edit) can remove staff's.
  await check("staff can't remove someone else's comment", deleteDoc(C(staff, "k13")), false);
  await check("you remove your own comment", deleteDoc(C(mgr, "k13")), true);
  await check("a team editor removes someone's comment", deleteDoc(C(mgr, "k2")), true);
  await check("the sharer clears comments on their shared task", deleteDoc(C(staff, "k10")), true);
  await check("the owner removes any comment", deleteDoc(C(owner, "k1")), true);
  // 2026-12-19: Chat. A direct chat ("dm:<uid>:<uid>") is only for its two people.
  const dm = "dm:mgr:staff";
  await check("staff writes to mgr directly", setDoc(C(staff, "d1"), c({ on: "direct", teamId: dm, text: "Hey Maya" })), true);
  await check("mgr reads the direct chat", Q(mgr, where("on", "==", "direct"), where("teamId", "==", dm)), true);
  await check("the space's owner can't read someone's direct chat", Q(owner, where("on", "==", "direct"), where("teamId", "==", dm)), false);
  await check("can't write into someone else's direct chat", setDoc(C(owner, "d2"), c({ on: "direct", teamId: dm, authorUid: "owner" })), false);
  await check("a direct chat can't pose as a team space", setDoc(C(staff, "d3"), c({ on: "team", teamId: dm })), false);
  await check("a stranger can't open a direct chat with a member", setDoc(C(stranger, "d4"), c({ on: "direct", teamId: "dm:staff:stranger", authorUid: "stranger" })), false);
  await check("a team editor can't remove someone's direct message", deleteDoc(C(mgr, "d1")), false);
  await check("you remove your own direct message", deleteDoc(C(staff, "d1")), true);
  // 2026-12-19: channels anyone can make; only the people in them see them.
  const CH = (db, id) => doc(db, "businesses", B, "channels", id);
  const ch = (o = {}) => ({ name: "Trainees", members: ["staff", "mgr"], createdBy: "staff", createdAt: serverTimestamp(), ...o });
  await check("staff (no team edit) makes a channel", setDoc(CH(staff, "c1"), ch()), true);
  await check("can't make a channel you're not in", setDoc(CH(staff, "c2"), ch({ members: ["mgr"] })), false);
  await check("can't make a channel as someone else", setDoc(CH(staff, "c3"), ch({ createdBy: "mgr" })), false);
  await check("a stranger can't make a channel", setDoc(CH(stranger, "c4"), ch({ members: ["stranger"], createdBy: "stranger" })), false);
  await check("people in it read the channel", getDoc(CH(mgr, "c1")), true);
  await check("the owner (not in it) can't read the channel", getDoc(CH(owner, "c1")), false);
  await check("list the channels you're in", getDocs(query(collection(mgr, "businesses", B, "channels"), where("members", "array-contains", "mgr"))), true);
  await check("only the maker changes who's in it", updateDoc(CH(mgr, "c1"), { members: ["mgr"] }), false);
  await check("the maker adds someone", updateDoc(CH(staff, "c1"), { members: ["staff", "mgr", "owner"] }), true);
  await updateDoc(CH(staff, "c1"), { members: ["staff", "mgr"] });
  const chKey = "ch:c1";
  await check("post in your channel", setDoc(C(mgr, "h1"), c({ on: "channel", teamId: chKey, authorUid: "mgr", authorName: "Maya" })), true);
  await check("people in it read the channel's messages", Q(staff, where("on", "==", "channel"), where("teamId", "==", chKey)), true);
  await check("the owner (not in it) can't read its messages", Q(owner, where("on", "==", "channel"), where("teamId", "==", chKey)), false);
  await check("the owner (not in it) can't post in it", setDoc(C(owner, "h2"), c({ on: "channel", teamId: chKey, authorUid: "owner" })), false);
  await check("a channel can't pose as a team space", setDoc(C(staff, "h3"), c({ on: "team", teamId: chKey })), false);
  // 2026-12-19: every comment is a notebook block.
  await check("a checklist block", setDoc(C(staff, "h4"), c({ on: "channel", teamId: chKey, text: "☐ Call back", block: { type: "checklist", items: [{ id: "i1", text: "Call back", checked: false }] } })), true);
  // 2026-12-22: a list with a title line.
  await check("a list with a title line", setDoc(C(staff, "h4t"), c({ on: "channel", teamId: chKey, text: "Snacks\nChips", block: { type: "list", titled: true } })), true);
  await check("titled must be true or false", setDoc(C(staff, "h4u"), c({ on: "channel", teamId: chKey, text: "Snacks", block: { type: "list", titled: "yes" } })), false);
  await check("a block of an unknown type refused", setDoc(C(staff, "h5"), c({ on: "channel", teamId: chKey, block: { type: "script" } })), false);
  await check("change your block's type", updateDoc(C(staff, "h4"), { text: "Call back", block: { type: "heading" }, editedAt: serverTimestamp() }), true);
  await check("the maker deletes the channel", deleteDoc(CH(staff, "c1")), true);
  // 2026-12-19: your connections, in your own account only.
  await check("save a connection", setDoc(doc(staff, "users", "staff", "contacts", "mgr"), { name: "Maya", username: "maya", details: [{ label: "Phone", value: "555" }], updatedAt: serverTimestamp() }), true);
  await check("no one else reads your connections", getDoc(doc(mgr, "users", "staff", "contacts", "mgr")), false);
  // 2026-12-13: the name under a shared-page change.
  await setDoc(doc(staff, "businesses", B, "shared", "s9"), { kind: "page", ownerUid: "staff", ownerName: "Sam", teamId: "", access: "edit", title: "Plan",
    task: null, page: { blocks: [] }, updatedAt: "2026-12-13T10:00:00Z", updatedBy: "staff", updatedByName: "Sam" });
  await check("a teammate's edit carries their name", updateDoc(doc(mgr, "businesses", B, "shared", "s9"), { page: { blocks: [{ type: "text", text: "Step 1" }] }, updatedAt: "2026-12-13T11:00:00Z", updatedBy: "mgr", updatedByName: "Maya" }), true);
}

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
