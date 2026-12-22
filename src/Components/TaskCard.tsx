import { Fragment, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";
import CheckList, { checklistProgress } from "./Checklist";
import type { ChecklistItem } from "./Checklist";
import { TASK_STATUSES, taskStatusLabel } from "../Data/tasks";
import { DateField } from "./DateTimeFields";
import { moodNames } from "../Data/moods";

// ── Field order (shared by every task card) ─────────────────────────────
// One order for all cards, saved on this computer. Lives in this file so
// there are no extra store/editor files to maintain.

type TaskCardField = "dueDate" | "title" | "status" | "mood" | "priority";
// 2026-12-16 (Shaq): the More button and the checklist's progress bar can be
// placed too. When they come last, More and the progress bar sit on the right;
// 2026-12-16 (Shaq, round 17): Priority stays on the left with the title.
type CardSlot = TaskCardField | "more" | "progress";
const RIGHT_SIDE: CardSlot[] = ["more", "progress"];

const FIELD_LABELS: Record<CardSlot, string> = {
  more: "More",
  progress: "Progress bar",
  dueDate: "Due",
  title: "Title",
  status: "Status",
  mood: "Mood",
  priority: "Priority",
};

const DEFAULT_FIELD_ORDER: CardSlot[] = [
  "dueDate",
  "title",
  "status",
  "mood",
  "priority",
  "more",
  "progress",
];

const FIELD_ORDER_STORAGE_KEY = "taskCardFieldOrder";

// Only accept a saved order that contains every field exactly once;
// anything else falls back to the default.
function loadFieldOrder(): CardSlot[] {
  try {
    const raw = localStorage.getItem(FIELD_ORDER_STORAGE_KEY);
    if (!raw) return DEFAULT_FIELD_ORDER;

    let parsed = JSON.parse(raw);
    // An order saved before More and the progress bar could be placed.
    if (Array.isArray(parsed) && parsed.length === 5 && !parsed.includes("more")) parsed = [...parsed, "more", "progress"];
    if (
      Array.isArray(parsed) &&
      parsed.length === DEFAULT_FIELD_ORDER.length &&
      DEFAULT_FIELD_ORDER.every((field) => parsed.includes(field))
    ) {
      return parsed as CardSlot[];
    }
  } catch {
    // ignore and use the default
  }
  return DEFAULT_FIELD_ORDER;
}

let currentFieldOrder: CardSlot[] = loadFieldOrder();
const fieldOrderListeners = new Set<() => void>();

function subscribeToFieldOrder(listener: () => void) {
  fieldOrderListeners.add(listener);
  return () => {
    fieldOrderListeners.delete(listener);
  };
}

function getFieldOrderSnapshot() {
  return currentFieldOrder;
}

function moveField(field: CardSlot, direction: -1 | 1) {
  const index = currentFieldOrder.indexOf(field);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= currentFieldOrder.length) return;

  const next = [...currentFieldOrder];
  [next[index], next[target]] = [next[target], next[index]];
  currentFieldOrder = next;

  try {
    localStorage.setItem(FIELD_ORDER_STORAGE_KEY, JSON.stringify(currentFieldOrder));
  } catch {
    // saving failed; the order still applies until the app closes
  }

  fieldOrderListeners.forEach((listener) => listener());
}

// Up/down buttons shown inside the open accordion.
// 2026-12-16 (Shaq): More and the progress bar can be moved here too.
function FieldOrderEditor({ order }: { order: CardSlot[] }) {
  return (
    // 2026-12-12 (Shaq): folded away, so an open card isn't a wall of buttons.
    // 2026-12-12 (Shaq, round 8): open by default, plainer name. It still
    // folds, and the fold is per card (not remembered).
    <details open className="task-card-layout" onClick={(event) => event.stopPropagation()}>
      <summary>Arrange the top of this card</summary>
      {order.map((field, index) => (
        <div
          key={field}
          style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}
        >
          <span style={{ minWidth: "180px" }}>
            {index + 1}. {FIELD_LABELS[field]}
          </span>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => moveField(field, -1)}
          >
            ↑
          </button>
          <button
            type="button"
            disabled={index === order.length - 1}
            onClick={() => moveField(field, 1)}
          >
            ↓
          </button>
        </div>
      ))}
    </details>
  );
}

type TaskCardProps = {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  mood: string;
  priority: string;
  dueDate: string;
  updatedAt: string;

  checklist: ChecklistItem[];
  onChecklistChange: (items: ChecklistItem[]) => void;

  onDelete: () => void;
  onEdit: () => void;
  // 2026-11-29: given on notebook and journey pages only. Takes the
  // card off the page and keeps the task.
  onRemove?: () => void;

  // 2026-12-11 (Shaq): given on notebook and journey pages. The header
  // fields become editable right on the card (title, due date, status,
  // mood, priority), so a new blank card can be filled in as you go.
  status?: string;
  onFieldChange?: (patch: TaskFieldPatch) => void;
};

export type TaskFieldPatch = Partial<{
  title: string;
  dueDate: string;
  status: string;
  mood: string;
  priority: string;
  completed: boolean;
  completedAt: string | null;
}>;

// Same choices as the Edit Task popup.
// 2026-12-22 (Shaq): every mood, your own ones too (Data/moods.ts).
const PRIORITY_OPTIONS = ["High", "Medium", "Low"];
// 2026-12-12: the one shared status list (Data/tasks.ts).
const STATUS_OPTIONS: string[] = [...TASK_STATUSES];

// Keeps keys and clicks inside a field from reaching the page editor
// (Enter making a new block, Backspace deleting one, a click opening
// the card).
const keepInside = {
  onClick: (event: React.MouseEvent) => event.stopPropagation(),
  onPointerDown: (event: React.PointerEvent) => event.stopPropagation(),
  onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
    event.stopPropagation();
    if (event.key === "Enter" && event.currentTarget instanceof HTMLInputElement) {
      event.currentTarget.blur();
    }
  },
};

// Text that saves when you leave the field (or press Enter), so the
// task isn't rewritten on every key.
function TitleField({ value, onSave }: { value: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setDraft(value);
  }
  return (
    <input
      className="task-chip__field task-chip__field--title"
      value={draft}
      placeholder="Name this task"
      aria-label="Title"
      size={Math.max(draft.length, 14)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => { if (draft !== value) onSave(draft); }}
      {...keepInside}
    />
  );
}

function SelectField({ label, value, options, onSave }: {
  label: string;
  value: string;
  options: string[];
  onSave: (value: string) => void;
}) {
  const list = options.includes(value) || !value ? options : [value, ...options];
  return (
    <select
      className="task-chip__field"
      aria-label={label}
      value={value}
      onChange={(event) => onSave(event.target.value)}
      {...keepInside}
    >
      {!value && <option value="">Pick</option>}
      {list.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  );
}

export default function TaskCard({
  title,
  notes,
  completed,
  mood,
  priority,
  dueDate,
  updatedAt,
  checklist,
  onChecklistChange,
  onDelete,
  onEdit,
  // 2026-11-29
  onRemove,
  // 2026-12-11
  status,
  onFieldChange,
}: TaskCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const fieldOrder = useSyncExternalStore(subscribeToFieldOrder, getFieldOrderSnapshot);
  const lines = notes.split("\n");

  // Every header chip, keyed by field. The saved order decides which
  // one renders first.
  // 2026-12-11: editable chips for cards on a page.
  const edit = onFieldChange;
  const setStatus = (next: string) => {
    const done = next === "Completed";
    edit?.({
      status: next,
      completed: done,
      completedAt: done ? new Date().toISOString() : null,
    });
  };
  const editableChips: Record<TaskCardField, ReactNode> | null = edit ? {
    dueDate: (
      <span key="dueDate" className="task-chip task-chip--edit">
        <strong>Due</strong>
        {/* 2026-12-16 (Shaq): the same type-or-pick date box as everywhere else. */}
        <span {...keepInside}>
          <DateField label="Due date" value={dueDate} onChange={(value) => edit({ dueDate: value })} />
        </span>
      </span>
    ),
    title: (
      <span key="title" className="task-chip task-chip--edit">
        <strong>Title</strong>
        <TitleField value={title} onSave={(next) => edit({ title: next })} />
      </span>
    ),
    status: (
      <span
        key="status"
        className={`task-chip task-chip--edit ${completed ? "task-status-done" : "task-status-active"}`}
      >
        <strong>Status</strong>
        <SelectField
          label="Status"
          value={taskStatusLabel({ completed, status })}
          options={STATUS_OPTIONS}
          onSave={setStatus}
        />
      </span>
    ),
    mood: (
      <span key="mood" className="task-chip task-chip--edit">
        <strong>Mood</strong>
        <SelectField label="Mood" value={mood} options={[...new Set([...moodNames(), mood])]} onSave={(next) => edit({ mood: next })} />
      </span>
    ),
    priority: (
      <span key="priority" className="task-chip task-chip--edit">
        <strong>Priority</strong>
        <SelectField label="Priority" value={priority} options={PRIORITY_OPTIONS} onSave={(next) => edit({ priority: next })} />
      </span>
    ),
  } : null;

  const chips: Record<TaskCardField, ReactNode> = editableChips ?? {
    dueDate: (
      <span key="dueDate" className="task-chip">
        <strong>Due</strong> {dueDate}
      </span>
    ),
    title: (
      <span key="title" className="task-chip">
        <strong>Title</strong> {title}
      </span>
    ),
    status: (
      <span
        key="status"
        className={`task-chip ${completed ? "task-status-done" : "task-status-active"}`}
      >
        <strong>Status</strong> {taskStatusLabel({ completed, status })}
      </span>
    ),
    mood: (
      <span key="mood" className="task-chip">
        <strong>Mood</strong> {mood}
      </span>
    ),
    priority: (
      <span key="priority" className="task-chip">
        <strong>Priority</strong> {priority}
      </span>
    ),
  };

  // 2026-12-12 (Shaq): a clear handle to open the card. With the chips
  // now editable there was little left to click on.
  const toggle = (
    <button
      type="button"
      className="task-card-toggle"
      data-no-fit
      aria-expanded={isOpen}
      onClick={(event) => {
        event.stopPropagation();
        setIsOpen(!isOpen);
      }}
    >
      {isOpen ? "Less" : "More"}
      {isOpen ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
    </button>
  );

  const progress = checklistProgress(checklist);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const progressChip = progress.total > 0 ? (
    <span className="task-card-progress checklist-progress" title={`${progress.done} of ${progress.total} done`}>
      <span className="checklist-progress__bar"><span style={{ width: `${percent}%` }} /></span>
      <span className="checklist-progress__count">{progress.done}/{progress.total}</span>
    </span>
  ) : null;
  // Where the right-hand group starts: More and the progress bar at the end.
  const slot = (field: CardSlot) => (field === "more" ? toggle : field === "progress" ? progressChip : chips[field]);
  let rightFrom = fieldOrder.length;
  while (rightFrom > 0 && RIGHT_SIDE.includes(fieldOrder[rightFrom - 1])) rightFrom--;

  return (
    <div className="glass-panel task-card">
      <div
        className="task-card-header"
        onClick={() => setIsOpen(!isOpen)}
      >
        {/* 2026-12-16 (Shaq): More and the progress bar are placed like the
            other fields. More and the progress bar sit on the
            right. A click anywhere else on the header toggles the card too. */}
        {fieldOrder.slice(0, rightFrom).map((field) => (
          <Fragment key={field}>{slot(field)}</Fragment>
        ))}
        {rightFrom < fieldOrder.length && (
          <span className="task-card-right">
            {fieldOrder.slice(rightFrom).map((field) => (
              <Fragment key={field}>{slot(field)}</Fragment>
            ))}
          </span>
        )}
      </div>

      {/* 2026-11-30: notes sit right under the title, above the
          checklist, so they're in view while writing the items. */}
      {isOpen && notes.trim() !== "" && (
        <div style={{ marginTop: "10px" }}>
          {lines.map((line, index) => (
            <p key={index} className="task-note-line">{line}</p>
          ))}
        </div>
      )}

      <div
        onClick={(event) => event.stopPropagation()}
        style={{ marginTop: "10px" }}
      >
        {/* 2026-12-04: the same rich-text items as checklist blocks:
            Ctrl/Cmd + B, I, U and right-click formatting, saved with
            the task. Older items (no formatting) show as before. */}
        <CheckList
          rich
          ownFormatMenu
          items={checklist}
          onItemsChange={onChecklistChange}
        />
      </div>

      {isOpen && (
        <>
          {/* 2026-11-30: notes moved above the checklist. */}
          <div className="task-updated">Updated: {updatedAt}</div>
          {/* 2026-12-12 (Shaq): small buttons in one row, not full width. */}
          <div className="task-card-actions" onClick={(event) => event.stopPropagation()}>
            <button onClick={onEdit}>Edit Task</button>
            {/* 2026-11-29 */}
            {onRemove && (
              <button
                onClick={onRemove}
                title="Take this card off the page. The task is kept."
              >
                Remove from Page
              </button>
            )}
            <button onClick={onDelete}>Delete Task</button>
          </div>

          <FieldOrderEditor order={fieldOrder} />
        </>
      )}
    </div>
  );
}