// ======================================================
// DayHours.tsx
// ------------------------------------------------------
// 2026-12-14 (Shaq): the hour view of one calendar day, like Notion
// Calendar's day column. The first click on a date picks it (the day's
// list and tasks below the month, as before); clicking the same date
// again opens this. Two clicks, not a double click, so it works the same
// with a finger on a phone.
//
// All day first, then 12 AM to 11 PM. Every hour starts empty; scroll
// through them. Click an hour to put something there:
//   Words / Checklist  a block on that hour (Data/dayBlocks.ts)
//   Reminder           a reminder at that time (Data/reminders.ts)
//   Task               a new task with that time
//   Meeting            a meeting at that time (Business, 2026-12-15)
// Tasks, reminders and meetings that already have a time sit in their
// hour; click one to open it.
// ======================================================

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import CheckList from "../../Components/Checklist";
import type { Task } from "../../Data/tasks";
import type { Reminder } from "../../Data/reminders";
import type { Meeting } from "../business/types";
import { clockTime } from "../business/features";
import { formatMoney } from "../business/paymentSchedule";
import { auth } from "../../Services/firebase/config";
import {
    deleteDayBlock,
    newDayBlock,
    upsertDayBlock,
    useDayBlocks,
    type DayBlock,
} from "../../Data/dayBlocks";

type Payment = { id: string; label: string; amountCents: number; direction: "in" | "out"; personal?: boolean };

type Props = {
    day: string;                 // "YYYY-MM-DD"
    tasks: Task[];               // the tasks on this day
    reminders: Reminder[];       // the reminders that go off this day
    meetings: Meeting[];
    payments: Payment[];
    onChangeDay: (step: number) => void;
    onClose: () => void;
    onOpenTask: (task: Task) => void;
    onOpenReminder: (reminder: Reminder) => void;
    onNewReminder: (hour: number) => void;
    onNewTask: (hour: number) => void;
    // 2026-12-15 (Shaq): a meeting at that hour (Business, when there's one).
    onNewMeeting?: (hour: number) => void;
    // The Calendar's business and My budget colours (the view sits outside it).
    style?: CSSProperties;
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export function hourLabel(hour: number): string {
    if (hour === -1) return "All day";
    const h = hour % 12 === 0 ? 12 : hour % 12;
    // 2026-12-16 (Shaq, round 18): "9:00 AM", never "9 AM".
    return `${h}:00 ${hour < 12 ? "AM" : "PM"}`;
}

const hourOf = (hhmm: string) => Number((hhmm || "0").split(":")[0]) || 0;

export default function DayHours({
    day,
    tasks,
    reminders,
    meetings,
    payments,
    onChangeDay,
    onClose,
    onOpenTask,
    onOpenReminder,
    onNewReminder,
    onNewTask,
    onNewMeeting,
    style,
}: Props) {
    const blocks = useDayBlocks().filter((block) => block.day === day);
    // The hour whose "add" choices are showing.
    const [adding, setAdding] = useState<number | null>(null);
    // A block just added, so its words box takes the cursor.
    const [fresh, setFresh] = useState<string | null>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const date = new Date(`${day}T12:00:00`);
    const isToday = day === new Date().toLocaleDateString("en-CA");

    // Opens on the working day: the current hour today, 8 AM otherwise.
    useEffect(() => {
        const list = listRef.current;
        const row = list?.querySelector<HTMLElement>(`[data-hour="${isToday ? Math.max(0, new Date().getHours() - 1) : 8}"]`);
        if (list && row) list.scrollTop = row.offsetTop - list.offsetTop;
        setAdding(null);
    }, [day, isToday]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            if (adding !== null) setAdding(null); else onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [adding, onClose]);

    function addBlock(hour: number, type: DayBlock["type"]) {
        const block = newDayBlock(day, hour, type, auth.currentUser?.uid ?? null);
        upsertDayBlock(block);
        setFresh(block.id);
        setAdding(null);
    }

    // What already has a time sits in its hour; the rest is "All day".
    const timedTasks = tasks.filter((task) => task.schedule && !task.schedule.allDay && task.dueDate === day);
    const untimedTasks = tasks.filter((task) => !timedTasks.includes(task) && task.dueDate === day);
    const timedReminders = reminders.filter((reminder) => !reminder.schedule.allDay);
    const allDayReminders = reminders.filter((reminder) => reminder.schedule.allDay);

    // A plain function, not a component, so typing never remounts the row.
    function renderRow(hour: number) {
        const here = blocks.filter((block) => block.hour === hour);
        const rowTasks = hour === -1 ? untimedTasks : timedTasks.filter((task) => hourOf(task.schedule!.start) === hour);
        const rowReminders = hour === -1 ? allDayReminders : timedReminders.filter((reminder) => hourOf(reminder.schedule.start) === hour);
        const rowMeetings = hour === -1 ? [] : meetings.filter((meeting) => hourOf(meeting.start) === hour);
        const rowPayments = hour === -1 ? payments : [];
        const now = isToday && hour === new Date().getHours();
        return (
            <div key={hour} className={`day-hours__row${hour === -1 ? " day-hours__row--allday" : ""}${now ? " day-hours__row--now" : ""}`} data-hour={hour}>
                <span className="day-hours__label">{hourLabel(hour)}</span>
                <div
                    className="day-hours__slot"
                    // Clicking the empty part of an hour offers what to add.
                    onClick={(event) => {
                        if (event.target === event.currentTarget) setAdding(adding === hour ? null : hour);
                    }}
                >
                    {rowMeetings.map((meeting) => (
                        <span key={meeting.id} className="day-hours__item day-hours__item--meeting">
                            {clockTime(meeting.start)} {meeting.title}
                        </span>
                    ))}
                    {rowPayments.map((item) => (
                        <span key={item.id} className={`day-hours__item day-hours__item--money${item.personal ? " day-hours__item--personal" : ""}`}>
                            {item.personal ? "My budget · " : ""}{item.label} {item.direction === "in" ? "+" : "−"}{formatMoney(item.amountCents)}
                        </span>
                    ))}
                    {rowReminders.map((reminder) => (
                        <button key={reminder.id} type="button" className="day-hours__item day-hours__item--reminder" onClick={() => onOpenReminder(reminder)}>
                            🔔 {!reminder.schedule.allDay && `${clockTime(reminder.schedule.start)} `}{reminder.title}
                        </button>
                    ))}
                    {rowTasks.map((task) => (
                        <button key={task.id} type="button" className="day-hours__item day-hours__item--task" onClick={() => onOpenTask(task)}>
                            {task.schedule && !task.schedule.allDay && `${clockTime(task.schedule.start)} `}{task.title || "Untitled task"}
                            <span className="day-hours__status">{task.status}</span>
                        </button>
                    ))}

                    {here.map((block) => (
                        <div key={block.id} className={`day-hours__block day-hours__block--${block.type}`}>
                            {block.type === "text" ? (
                                <textarea
                                    className="day-hours__words"
                                    aria-label={`Words at ${hourLabel(hour)}`}
                                    placeholder="Type here…"
                                    autoFocus={fresh === block.id}
                                    rows={Math.max(1, block.text.split("\n").length)}
                                    value={block.text}
                                    onChange={(event) => upsertDayBlock({ ...block, text: event.target.value })}
                                    // An empty words block goes away when you leave it.
                                    onBlur={(event) => { if (!event.target.value.trim()) deleteDayBlock(block.id); }}
                                />
                            ) : (
                                <CheckList
                                    titleLine
                                    items={block.items}
                                    focused={fresh === block.id}
                                    onItemsChange={(items) => upsertDayBlock({ ...block, items })}
                                />
                            )}
                            <button
                                type="button"
                                className="day-hours__remove"
                                aria-label="Remove this block"
                                title="Remove"
                                onClick={() => deleteDayBlock(block.id)}
                            >
                                <X size={12} aria-hidden="true" />
                            </button>
                        </div>
                    ))}

                    {adding === hour && (
                        <div className="day-hours__add" role="group" aria-label={`Add at ${hourLabel(hour)}`}>
                            <button type="button" onClick={() => addBlock(hour, "text")}>Words</button>
                            <button type="button" onClick={() => addBlock(hour, "checklist")}>Checklist</button>
                            <button type="button" onClick={() => { setAdding(null); onNewReminder(hour); }}>Reminder</button>
                            <button type="button" onClick={() => { setAdding(null); onNewTask(hour); }}>Task</button>
                            {onNewMeeting && <button type="button" onClick={() => { setAdding(null); onNewMeeting(hour); }}>Meeting</button>}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return createPortal(
        <div className="day-hours-overlay" style={style} onClick={(event) => event.target === event.currentTarget && onClose()}>
            <section className="day-hours" aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, hour by hour`}>
                <header className="day-hours__head">
                    <button type="button" className="day-hours__step" aria-label="Day before" onClick={() => onChangeDay(-1)}>
                        <ChevronLeft size={16} aria-hidden="true" />
                    </button>
                    <h2>
                        <span className="day-hours__weekday">{date.toLocaleDateString(undefined, { weekday: "short" })}</span>
                        <span className={`day-hours__date${isToday ? " day-hours__date--today" : ""}`}>{date.getDate()}</span>
                        <span className="day-hours__month">{date.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
                    </h2>
                    <button type="button" className="day-hours__step" aria-label="Next day" onClick={() => onChangeDay(1)}>
                        <ChevronRight size={16} aria-hidden="true" />
                    </button>
                    <button type="button" className="day-hours__close" onClick={onClose}>Back to the month</button>
                </header>
                <p className="day-hours__hint">
                    Click an hour to add words, a checklist, a reminder{onNewMeeting ? ", a task or a meeting" : " or a task"} there.
                </p>
                <div className="day-hours__list" ref={listRef}>
                    {renderRow(-1)}
                    {HOURS.map((hour) => renderRow(hour))}
                </div>
            </section>
        </div>,
        document.body,
    );
}
