// 2026-12-12 — Completed tasks stay put.
// Run: npx tsx --test tests/tasks/taskLifecycle.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyChecklistChange,
  carryTaskForward,
  pickTaskCopy,
  reopenTask,
  backfillTask,
  taskStatusLabel,
  type Task,
} from "../../src/Data/tasks";

const base: Task = {
  id: "t1",
  userId: "u1",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  completedAt: null,
  title: "Read chapter 4",
  notes: "",
  completed: false,
  mood: "Focused",
  status: "In Progress",
  priority: "Medium",
  dueDate: "2026-12-01",
  checklist: [
    { id: "a", text: "Read", checked: false },
    { id: "b", text: "Notes", checked: false },
  ],
};

const tickAll = (task: Task) =>
  applyChecklistChange(task, task.checklist.map((item) => ({ ...item, checked: true })));

test("ticking every item completes the task and stamps the day", () => {
  const done = tickAll(base);
  assert.equal(done.completed, true);
  assert.equal(done.status, "Completed");
  assert.ok(done.completedAt);
});

test("a completed task never moves forward", () => {
  const done = { ...tickAll(base), dueDate: "2026-12-05" };
  const later = carryTaskForward(done, "2026-12-12");
  assert.equal(later.dueDate, "2026-12-05");
  assert.equal(later.completed, true);
});

test("an open task moves forward to today", () => {
  const moved = carryTaskForward(base, "2026-12-12");
  assert.equal(moved.dueDate, "2026-12-12");
  assert.equal(moved.updatedAt, base.updatedAt);
});

test("an old open copy with a NEWER stamp does not undo a completion", () => {
  const done = { ...tickAll(base), completedAt: "2026-12-10T09:00:00.000Z", updatedAt: "2026-12-10T09:00:00.000Z" };
  const oldCopy = { ...base, updatedAt: "2026-12-11T09:00:00.000Z" };
  assert.equal(pickTaskCopy(oldCopy, done), done);
  assert.equal(pickTaskCopy(done, oldCopy), done);
});

test("a real reopen after the completion wins", () => {
  const done = { ...tickAll(base), completedAt: "2026-12-10T09:00:00.000Z" };
  const reopened = reopenTask(done, "In Progress");
  assert.equal(pickTaskCopy(done, reopened), reopened);
});

test("two open copies: newest edit wins", () => {
  const a = { ...base, title: "A", updatedAt: "2026-12-02T00:00:00.000Z" };
  const b = { ...base, title: "B", updatedAt: "2026-12-03T00:00:00.000Z" };
  assert.equal(pickTaskCopy(a, b), b);
});

test("the empty row a checklist adds itself is not an edit", () => {
  const empty = { ...base, checklist: [] };
  const seeded = applyChecklistChange(empty, [{ id: "s", text: "", checked: false }]);
  assert.equal(seeded.updatedAt, empty.updatedAt);
});

test("moving a completed task's due date keeps it completed and where you put it", () => {
  const done = tickAll(base);
  const moved = { ...done, dueDate: "2026-12-20", updatedAt: new Date().toISOString() };
  const later = carryTaskForward(moved, "2026-12-25");
  assert.equal(later.completed, true);
  assert.equal(later.dueDate, "2026-12-20");
  assert.deepEqual(later.checklist.map((c) => c.checked), [true, true]);
});

test("moving an open task's due date keeps its status and checks", () => {
  const half = applyChecklistChange(base, [{ ...base.checklist[0], checked: true }, base.checklist[1]]);
  const moved = { ...half, dueDate: "2026-12-30", status: "In Progress" };
  const same = carryTaskForward(moved, "2026-12-12");
  assert.equal(same, moved);
});

test("every task shows one of the real statuses", () => {
  assert.equal(taskStatusLabel({ completed: true, status: "In Progress" }), "Completed");
  assert.equal(taskStatusLabel({ completed: false, status: "Active" }), "In Progress");
  assert.equal(taskStatusLabel({ completed: false, status: "Not Started" }), "Not Started");
  assert.equal(backfillTask({ ...base, status: "Active" }).status, "In Progress");
});
