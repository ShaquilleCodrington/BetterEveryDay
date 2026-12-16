// 2026-12-14: your own budget on the Calendar.
import { PERSONAL_COLOR, usePersonalMoney } from "../Features/business/personalMoney";
import { useMemo, useState } from "react";
import type { Task } from "../Data/tasks";
import type { ChecklistItem } from "../Components/Checklist";
import TaskCard from "../Components/TaskCard";
import EditTaskPopup from "../Components/EditTaskPopup";
import { alarmLabel, defaultReminderSchedule, timeLabel } from "../Features/schedule/schedule";
// 2026-12-12: reminders show on the Calendar and can be made here.
import { newReminder, occursOn, type Reminder } from "../Data/reminders";
import { useReminders } from "../Features/schedule/useReminders";
import ReminderPopup from "../Features/schedule/ReminderPopup";
// 2026-10-18 — Create Task popup, reused from the Task List page
import CreateTaskPopup from "../Components/CreateTaskPopup";
// 2026-12-14 (Shaq): click a picked date again to see it hour by hour.
import DayHours from "../Features/Calendar/DayHours";
import { defaultSchedule, type Schedule } from "../Features/schedule/schedule";
import {
  changeCalendarMonth,
  // 2026-10-18 — today's date as the default for a new task
  createCalendarDate,
  getCalendarMonthDays,
  getCurrentCalendarMonth,
  getTaskDateKind,
  groupCalendarEventsByDate,
  parseCalendarDate,
} from "../Features/Calendar/calendar";
import type {
  CalendarDate,
  CalendarDateKind,
  CalendarEvent,
  CalendarMonth,
} from "../Features/Calendar/calendar";
// 2026-12-04: the coloured count circles.
// 2026-12-08: in Business mode, pay dates, bills and invoices show too.
import { useWorkspaceMode } from "../Data/workspaceMode";
import { useBusiness } from "../Features/business/businessStorage";
import { MeetingPopup } from "../Features/business/GroupPanels";
import { canSeePayment } from "../Features/business/roles";
import { clockTime, meetingEnd, meetingsFor, myTeamIdsIn } from "../Features/business/features";
import type { Meeting } from "../Features/business/types";
import { auth } from "../Services/firebase/config";
import {
  DEFAULT_BUSINESS_COLOR,
  formatMoney,
  groupPaymentsByDate,
  paymentsBetween,
} from "../Features/business/paymentSchedule";
import { getInvoices } from "../Features/invoice/invoiceStorage";

type CalendarPageProps = {
  tasks: Task[];
  calendarEvents: CalendarEvent[];
  // 2026-10-18 — Calendar creates tasks through the shared task handler
  onCreateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onEditTask: (task: Task) => void;
  onChecklistChange: (
    taskId: string,
    items: ChecklistItem[]
  ) => void;
};

const MAX_VISIBLE_EVENTS = 3;

// 2026-12-04: the order of the count circles in the narrow view.
const DATE_KINDS: CalendarDateKind[] = ["created", "working", "completed"];

const WEEKDAY_LABELS = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
];

export default function CalendarPage({
  tasks,
  calendarEvents,
  onCreateTask,
  onDeleteTask,
  onEditTask,
  onChecklistChange,
}: CalendarPageProps) {
  const [calendarMonth, setCalendarMonth] =
    useState<CalendarMonth>(getCurrentCalendarMonth);

  const [selectedDate, setSelectedDate] =
    useState<CalendarDate | null>(null);

  const [editingTask, setEditingTask] =
    useState<Task | null>(null);

  // 2026-10-18 — Create Task popup visibility (UI state only, no task data)
  const [showCreateTaskPopup, setShowCreateTaskPopup] =
    useState(false);

  // 2026-12-14 (Shaq): the hour view of the picked date, and the time a
  // task made from one of its hours starts at.
  const [hoursOpen, setHoursOpen] = useState(false);
  const [newTaskSchedule, setNewTaskSchedule] =
    useState<Schedule | undefined>(undefined);

  // First click picks a date; a click on the picked date opens its hours.
  const pickDate = (date: CalendarDate) => {
    if (date === selectedDate) {
      setHoursOpen(true);
      return;
    }
    setSelectedDate(date);
  };

  const calendarDays = useMemo(
    () => getCalendarMonthDays(calendarMonth),
    [calendarMonth]
  );

  const tasksById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks]
  );

  // Events whose task no longer exists are dropped here, once, so the
  // badge count, the chips, and the selected-day list always agree.
  const eventsByDate = useMemo(
    () =>
      groupCalendarEventsByDate(
        calendarEvents.filter((calendarEvent) =>
          tasksById.has(calendarEvent.taskId)
        ),
        tasks
      ),
    [calendarEvents, tasks, tasksById]
  );

  const selectedEvents = selectedDate
    ? eventsByDate.get(selectedDate) ?? []
    : [];

  // 2026-12-08: Business mode adds money items for the 6 weeks shown.
  const [mode] = useWorkspaceMode();
  const { business, tier, update: updateBusiness } = useBusiness();
  // 2026-12-15 (Shaq): plan a meeting from the picked day or an hour.
  const [planningMeeting, setPlanningMeeting] = useState<{ date: string; start?: string } | null>(null);
  const canPlanMeetings = mode === "business" && !!business;
  // 2026-12-14 (Shaq): your own budget's bills and money in show in both
  // modes, in their own colour, apart from the business's items.
  const { personal } = usePersonalMoney();
  const paymentsByDate = useMemo(() => {
    if (calendarDays.length === 0) {
      return new Map<CalendarDate, ReturnType<typeof paymentsBetween>>();
    }
    const from = calendarDays[0].date;
    const to = calendarDays[calendarDays.length - 1].date;
    const mine = paymentsBetween(personal, [], from, to)
      .map((item) => ({ ...item, id: `personal:${item.id}`, personal: true }));
    const theirs = mode === "business" && business
      ? paymentsBetween(business, getInvoices(), from, to)
        // 2026-12-09: only what your tier may see (no pay dates without payroll).
        .filter((item) => canSeePayment(tier, item.kind))
      : [];
    return groupPaymentsByDate([...mine, ...theirs].sort((a, b) => a.date.localeCompare(b.date)));
  }, [mode, business, tier, calendarDays, personal]);

  // 2026-12-10: meetings in the business or group (yours and your teams').
  const meetingsByDate = useMemo(() => {
    const map = new Map<CalendarDate, Meeting[]>();
    if (mode !== "business" || !business || calendarDays.length === 0) return map;
    const from = calendarDays[0].date;
    const to = calendarDays[calendarDays.length - 1].date;
    // 2026-12-11: tier-only meetings show to that tier and above.
    const calendarUid = auth.currentUser?.uid ?? null;
    const calendarRank = business.solo || !calendarUid || business.ownerUid === calendarUid
        ? null
        : business.tiers.find((t) => t.id === business.employees.find((e) => e.uid === calendarUid)?.tierId)?.rank ?? 99;
    for (const meeting of meetingsFor(business, myTeamIdsIn(business, calendarUid), calendarRank)) {
      if (meeting.date < from || meeting.date > to) continue;
      map.set(meeting.date as CalendarDate, [...(map.get(meeting.date as CalendarDate) ?? []), meeting]);
    }
    return map;
  }, [mode, business, calendarDays]);

  const selectedMeetings = selectedDate
    ? meetingsByDate.get(selectedDate) ?? []
    : [];

  // 2026-12-12 (Shaq): reminders on each day shown, repeats worked out
  // day by day (nothing is copied ahead). Earliest time first.
  const reminders = useReminders();
  const [editingReminder, setEditingReminder] =
    useState<{ reminder: Reminder; isNew: boolean } | null>(null);
  const remindersByDate = useMemo(() => {
    const map = new Map<CalendarDate, Reminder[]>();
    const sorted = [...reminders].sort((a, b) =>
      (a.schedule.allDay ? "00:00" : a.schedule.start).localeCompare(b.schedule.allDay ? "00:00" : b.schedule.start));
    for (const calendarDay of calendarDays) {
      const onDay = sorted.filter((reminder) => occursOn(reminder, calendarDay.date));
      if (onDay.length) map.set(calendarDay.date, onDay);
    }
    return map;
  }, [reminders, calendarDays]);

  const selectedReminders = selectedDate
    ? remindersByDate.get(selectedDate) ?? []
    : [];

  const selectedPayments = selectedDate
    ? paymentsByDate.get(selectedDate) ?? []
    : [];

  const handlePreviousMonth = () => {
    setCalendarMonth((currentMonth) =>
      changeCalendarMonth(currentMonth, -1)
    );
  };

  const handleNextMonth = () => {
    setCalendarMonth((currentMonth) =>
      changeCalendarMonth(currentMonth, 1)
    );
  };

  const handleToday = () => {
    setCalendarMonth(getCurrentCalendarMonth());
  };

  return (
    <section
      className="calendar-page"
      // 2026-12-08: business items' colour, picked in the Business Hub.
      style={{
        ["--business-color" as string]: business?.color ?? DEFAULT_BUSINESS_COLOR,
        ["--personal-color" as string]: personal.color ?? PERSONAL_COLOR,
      }}
    >
      <div className="calendar-page__header">
        <button onClick={handlePreviousMonth}>Previous</button>

        <h1>
          {new Date(
            calendarMonth.year,
            calendarMonth.month,
            1
          ).toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          })}
        </h1>

        <button onClick={handleNextMonth}>Next</button>
        <button onClick={handleToday}>Today</button>
      </div>

      <div className="calendar-page__weekdays">
        {WEEKDAY_LABELS.map((weekdayLabel) => (
          <div key={weekdayLabel}>{weekdayLabel}</div>
        ))}
      </div>

      <div className="calendar-page__grid">
        {calendarDays.map((calendarDay) => {
          const dateEvents =
            eventsByDate.get(calendarDay.date) ?? [];

          // 2026-12-08: payments come first, then tasks fill the rest.
          const dateMeetings =
            meetingsByDate.get(calendarDay.date) ?? [];
          const visibleMeetings = dateMeetings.slice(0, MAX_VISIBLE_EVENTS);
          // 2026-12-12: reminders count toward the same 3 visible lines.
          const dateReminders =
            remindersByDate.get(calendarDay.date) ?? [];
          const visibleReminders = dateReminders.slice(
            0,
            Math.max(0, MAX_VISIBLE_EVENTS - visibleMeetings.length)
          );
          const datePayments =
            paymentsByDate.get(calendarDay.date) ?? [];
          const visiblePayments = datePayments.slice(
            0,
            Math.max(0, MAX_VISIBLE_EVENTS - visibleMeetings.length - visibleReminders.length)
          );

          const visibleEvents = dateEvents.slice(
            0,
            Math.max(0, MAX_VISIBLE_EVENTS - visibleMeetings.length - visibleReminders.length - visiblePayments.length)
          );

          const hiddenEventCount =
            dateEvents.length - visibleEvents.length +
            datePayments.length - visiblePayments.length +
            dateMeetings.length - visibleMeetings.length +
            dateReminders.length - visibleReminders.length;

          const isSelected =
            calendarDay.date === selectedDate;

          const dayClassName = [
            "calendar-page__day",
            !calendarDay.isCurrentMonth &&
              "calendar-page__day--outside",
            calendarDay.isToday &&
              "calendar-page__day--today",
            isSelected &&
              "calendar-page__day--selected",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            // A div, not a button: it contains buttons, and buttons can't nest.
            <div
              key={calendarDay.date}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              className={dayClassName}
              onClick={() =>
                pickDate(calendarDay.date)
              }
              onKeyDown={(event) => {
                // Ignore keys pressed on a title chip inside the day.
                if (event.target !== event.currentTarget) {
                  return;
                }

                if (
                  event.key === "Enter" ||
                  event.key === " "
                ) {
                  event.preventDefault();
                  pickDate(calendarDay.date);
                }
              }}
            >
              <span className="calendar-page__day-number">
                {calendarDay.dayNumber}
              </span>

              {/* 2026-12-04: one count circle per chip colour (created,
                  working, completed), so the narrow view keeps the same
                  colour coding as the chips. Was one blue circle. */}
              {dateEvents.length > 0 && (
                <span className="calendar-page__day-counts">
                  {DATE_KINDS.map((dateKind) => {
                    const count = dateEvents.filter((calendarEvent) => {
                      const task = tasksById.get(calendarEvent.taskId);

                      return (
                        task !== undefined &&
                        getTaskDateKind(task, calendarDay.date) === dateKind
                      );
                    }).length;

                    return count > 0 ? (
                      <span
                        key={dateKind}
                        className={`calendar-page__day-count calendar-page__day-count--${dateKind}`}
                      >
                        {count}
                      </span>
                    ) : null;
                  })}
                </span>
              )}

              {/* 2026-12-08: one business-colour circle in the narrow view. */}
              {datePayments.length + dateMeetings.length > 0 && (
                <span className="calendar-page__day-counts">
                  <span className="calendar-page__day-count calendar-page__day-count--business">
                    {datePayments.length + dateMeetings.length}
                  </span>
                </span>
              )}

              {(dateEvents.length > 0 || datePayments.length > 0 || dateMeetings.length > 0 || dateReminders.length > 0) && (
                <div className="calendar-page__day-events">
                  {visibleMeetings.map((meeting) => (
                    <span
                      key={meeting.id}
                      className="calendar-page__event calendar-page__event--business calendar-page__event--meeting"
                      title={`${clockTime(meeting.start)} ${meeting.title}`}
                    >
                      {clockTime(meeting.start)} {meeting.title}
                    </span>
                  ))}
                  {visibleReminders.map((reminder) => (
                    <span
                      key={reminder.id}
                      className="calendar-page__event calendar-page__event--reminder"
                      title={`${alarmLabel(reminder.schedule)} ${reminder.title}`}
                    >
                      🔔 {!reminder.schedule.allDay && <span className="calendar-page__time">{clockTime(reminder.schedule.start)} </span>}
                      {reminder.title}
                    </span>
                  ))}
                  {visiblePayments.map((item) => (
                    <span
                      key={item.id}
                      className={`calendar-page__event calendar-page__event--business${item.personal ? " calendar-page__event--personal" : ""}`}
                      title={`${item.personal ? "My budget: " : ""}${item.label} ${formatMoney(item.amountCents)}`}
                    >
                      {item.label}
                    </span>
                  ))}

                  {visibleEvents.map((calendarEvent) => {
                    const task = tasksById.get(
                      calendarEvent.taskId
                    );

                    if (!task) {
                      return null;
                    }

                    // 2026-10-18 — Chip color by lifecycle day
                    const dateKind = getTaskDateKind(
                      task,
                      calendarDay.date
                    );

                    return (
                      <span
                        key={calendarEvent.id}
                        className={`calendar-page__event calendar-page__event--${dateKind}`}
                        title={task.schedule ? `${timeLabel(task.schedule)} ${task.title}` : task.title}
                      >
                        {/* 2026-12-12: tasks with a time show it first, like meetings. */}
                        {task.schedule && !task.schedule.allDay && (
                          <span className="calendar-page__time">{clockTime(task.schedule.start)} </span>
                        )}
                        {task.title}
                        {task.schedule?.repeat && task.schedule.repeat !== "none" && <span className="calendar-page__repeat" aria-label="Repeats"> ↻</span>}
                      </span>
                    );
                  })}

                  {hiddenEventCount > 0 && (
                    <span className="calendar-page__more">
                      +{hiddenEventCount} more
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 2026-10-18 — Create Task button, always shown under the calendar */}
      <div className="calendar-page__actions">
        <button
          className="btn-primary"
          onClick={() => setShowCreateTaskPopup(true)}
        >
          + Create New Task
        </button>
        {/* 2026-12-12: a reminder on its own, not tied to a task. */}
        <button
          onClick={() => setEditingReminder({
            reminder: newReminder("", selectedDate ?? createCalendarDate(new Date()), defaultReminderSchedule(), auth.currentUser?.uid ?? null),
            isNew: true,
          })}
        >
          + New Reminder
        </button>
      </div>

      {selectedDate && (
        <div className="calendar-page__selected-date">
          <h2>
            {parseCalendarDate(
              selectedDate
            ).toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </h2>
          {/* 2026-12-14 (Shaq): the hour view opens from a second click. */}
          <button
            type="button"
            className="calendar-page__hours-open"
            onClick={() => setHoursOpen(true)}
          >
            See it hour by hour
          </button>
          {canPlanMeetings && (
            <button
              type="button"
              className="calendar-page__hours-open"
              onClick={() => setPlanningMeeting({ date: selectedDate })}
            >
              + Plan a meeting
            </button>
          )}

          {/* 2026-12-12: reminders on this day; click one to change it. */}
          {selectedReminders.length > 0 && (
            <ul className="calendar-page__payments">
              {selectedReminders.map((reminder) => (
                <li key={reminder.id} className="calendar-page__payment calendar-page__reminder">
                  {/* 2026-12-16 (Shaq, round 18): the time first, on one line; the words fill the rest. */}
                  <span className="calendar-page__when">{alarmLabel(reminder.schedule)}</span>
                  <button
                    type="button"
                    className="calendar-page__reminder-open"
                    onClick={() => setEditingReminder({ reminder, isNew: false })}
                  >
                    🔔 <b>{reminder.title}</b>
                    {reminder.schedule.repeat !== "none" && <span className="calendar-page__repeat"> ↻</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* 2026-12-08: money due or coming in on this day. */}
          {selectedMeetings.length > 0 && (
            <ul className="calendar-page__payments">
              {selectedMeetings.map((meeting) => (
                <li key={meeting.id} className="calendar-page__payment calendar-page__meeting">
                  {/* 2026-12-16 (Shaq, round 18): "9:00 AM – 10:30 AM"; each time stays whole and
                      the end time drops to its own line only when there isn't room. */}
                  <span className="calendar-page__when">
                    <span>{clockTime(meeting.start)}</span> – <span>{clockTime(meetingEnd(meeting))}</span>
                  </span>
                  <span className="calendar-page__what">
                    <b>{meeting.title}</b>
                    {meeting.where && <> · {/^https?:\/\//.test(meeting.where)
                      ? <a href={meeting.where} target="_blank" rel="noreferrer">Join link</a>
                      : meeting.where}</>}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {selectedPayments.length > 0 && (
            <ul className="calendar-page__payments">
              {selectedPayments.map((item) => (
                <li
                  key={item.id}
                  className={`calendar-page__payment${item.personal ? " calendar-page__payment--personal" : ""}`}
                >
                  <span>{item.personal ? "My budget · " : ""}{item.label}</span>
                  <span>
                    {item.direction === "in" ? "+" : "−"}
                    {formatMoney(item.amountCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {selectedEvents.length === 0 ? (
            <p>No tasks on this day.</p>
          ) : (
            selectedEvents.map((calendarEvent) => {
              const task = tasksById.get(
                calendarEvent.taskId
              );

              if (!task) {
                return null;
              }

              return (
                <TaskCard
                  key={task.id}
                  {...task}
                  onDelete={() =>
                    onDeleteTask(task.id)
                  }
                  onEdit={() =>
                    setEditingTask(task)
                  }
                  onChecklistChange={(items) =>
                    onChecklistChange(
                      task.id,
                      items
                    )
                  }
                />
              );
            })
          )}
        </div>
      )}

      {editingTask && (
        <EditTaskPopup
          task={editingTask}
          onSave={(updatedTask) => {
            onEditTask(updatedTask);
            setEditingTask(null);
          }}
          onClose={() => setEditingTask(null)}
        />
      )}

      {editingReminder && (
        <ReminderPopup
          reminder={editingReminder.reminder}
          isNew={editingReminder.isNew}
          onSaved={() => setEditingReminder(null)}
          onDeleted={() => setEditingReminder(null)}
          onClose={() => setEditingReminder(null)}
        />
      )}

      {hoursOpen && selectedDate && (
        <DayHours
          day={selectedDate}
          style={{
            ["--business-color" as string]: business?.color ?? DEFAULT_BUSINESS_COLOR,
            ["--personal-color" as string]: personal.color ?? PERSONAL_COLOR,
          }}
          tasks={selectedEvents
            .map((calendarEvent) => tasksById.get(calendarEvent.taskId))
            .filter((task): task is Task => task !== undefined)}
          reminders={selectedReminders}
          meetings={selectedMeetings}
          payments={selectedPayments}
          onChangeDay={(step) => {
            const next = parseCalendarDate(selectedDate);
            next.setDate(next.getDate() + step);
            const nextDate = createCalendarDate(next);
            setSelectedDate(nextDate);
            // Keep the month behind it on the same day.
            setCalendarMonth({ year: next.getFullYear(), month: next.getMonth() });
          }}
          onClose={() => setHoursOpen(false)}
          onOpenTask={(task) => setEditingTask(task)}
          onOpenReminder={(reminder) => setEditingReminder({ reminder, isNew: false })}
          onNewReminder={(hour) => setEditingReminder({
            reminder: newReminder("", selectedDate, defaultReminderSchedule(`${String(Math.max(0, hour)).padStart(2, "0")}:00`), auth.currentUser?.uid ?? null),
            isNew: true,
          })}
          onNewMeeting={canPlanMeetings ? (hour) => setPlanningMeeting({
            date: selectedDate,
            start: hour === -1 ? undefined : `${String(hour).padStart(2, "0")}:00`,
          }) : undefined}
          onNewTask={(hour) => {
            setNewTaskSchedule(hour === -1
              ? { ...defaultSchedule(), allDay: true }
              : { ...defaultSchedule(), start: `${String(hour).padStart(2, "0")}:00` });
            setShowCreateTaskPopup(true);
          }}
        />
      )}

      {planningMeeting && business && (
        <MeetingPopup
          business={business}
          tier={tier}
          update={updateBusiness}
          date={planningMeeting.date}
          start={planningMeeting.start}
          onClose={() => setPlanningMeeting(null)}
        />
      )}

      {/* 2026-10-18 — New task starts on the selected day, or today */}
      {showCreateTaskPopup && (
        <CreateTaskPopup
          initialDueDate={
            selectedDate ?? createCalendarDate(new Date())
          }
          initialSchedule={newTaskSchedule}
          onCreate={(newTask) => {
            onCreateTask(newTask);
            setShowCreateTaskPopup(false);
            setNewTaskSchedule(undefined);
          }}
          onClose={() => {
            setShowCreateTaskPopup(false);
            setNewTaskSchedule(undefined);
          }}
        />
      )}
    </section>
  );
}
