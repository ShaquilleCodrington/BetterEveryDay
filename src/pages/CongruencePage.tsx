// ============================================================
// CongruencePage.tsx
// ------------------------------------------------------------
// Shows the three mood state cards (Focused, Planning, Recharge).
// When the user clicks "Enter [State]", we:
//   1. Save the selected mood to localStorage under "active-mood"
//   2. Fire a "mood-change" CustomEvent so starfield.js picks
//      it up immediately and starts transitioning its colours.
//   3. Navigate to the relevant page via the Link component.
//
// The starfield transition is purely visual — no page reload
// needed. The mood persists across page navigation so the
// starfield stays in the selected mood colour scheme until
// the user picks a different one.
//
// 2026-12-22 (Shaq): a Teams mood for all your team and business tasks
// (the black Teams look), moods of your own, and a Look for each mood.
// The moods live in Data/moods.ts.
// ============================================================

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getLastWorkedTaskTitle, getTaskCountByMood, getTasksByMood, getUpcomingTaskTitle, loadTasks, saveTasks } from "../Data/taskStorage";
import Tooltip from "../Components/Tooltip";
import { useConfirmDelete } from "../Components/ConfirmDialog";
import { MOODS_CHANGED, TEAMS_MOOD, VISUALS, addMood, allMoods, moodRoute, removeMood, setMoodVisual, type Mood, type VisualKey } from "../Data/moods";

// ── Mood card looks ──────────────────────────────────────────────────────
// The first three keep their own button words and colours.
const CARD: Record<string, { buttonText: string; tooltip: string; accentColor: string; accentGlow: string }> = {
  Focused: {
    buttonText: "Enter Focus",
    tooltip: "Switch to Focused and see tasks that need concentration",
    accentColor: "rgba(100, 160, 255, 0.6)",
    accentGlow: "rgba(80, 140, 255, 0.15)",
  },
  Planning: {
    buttonText: "Start Planning",
    tooltip: "Switch to Planning and see tasks for organizing ahead",
    accentColor: "rgba(255, 180, 60, 0.6)",
    accentGlow: "rgba(255, 160, 40, 0.15)",
  },
  Recharge: {
    buttonText: "Begin Recharge",
    tooltip: "Switch to Recharge and see lighter, lower-effort tasks",
    accentColor: "rgba(60, 220, 160, 0.6)",
    accentGlow: "rgba(40, 200, 140, 0.15)",
  },
  [TEAMS_MOOD]: {
    buttonText: "Enter Teams",
    tooltip: "Switch to Teams and see all your team and business tasks",
    accentColor: "rgba(220, 220, 220, 0.6)",
    accentGlow: "rgba(255, 255, 255, 0.12)",
  },
};
function cardFor(mood: Mood) {
  return CARD[mood.name] ?? {
    buttonText: `Enter ${mood.name}`,
    tooltip: `Switch to ${mood.name} and see its tasks`,
    accentColor: VISUALS[mood.visual].swatch,
    accentGlow: "rgba(255, 255, 255, 0.10)",
  };
}
const LOOKS = Object.entries(VISUALS) as [VisualKey, (typeof VISUALS)[VisualKey]][];

function useMoods(): Mood[] {
  const [moods, setMoods] = useState<Mood[]>(allMoods);
  useEffect(() => {
    const update = () => setMoods(allMoods());
    window.addEventListener(MOODS_CHANGED, update);
    return () => window.removeEventListener(MOODS_CHANGED, update);
  }, []);
  return moods;
}

export default function CongruencePage() {

  // Track which mood card is currently selected (highlighted)
  // Initialise from localStorage so the selection persists on re-visit
  const [activeMood, setActiveMood] = useState<string>(
    () => localStorage.getItem("active-mood") || "Focused"
  );
  const moods = useMoods();
  const { requestDelete, confirmDialog } = useConfirmDelete();
  const [newName, setNewName] = useState("");
  const [newWhat, setNewWhat] = useState("");
  const [newLook, setNewLook] = useState<VisualKey>("default");
  const [addError, setAddError] = useState<string | null>(null);

  // ── handleMoodSelect ─────────────────────────────────────────────────
  // Called when the user clicks a mood card button.
  // Saves the mood and triggers the starfield theme transition.
  function handleMoodSelect(moodKey: string) {
    // Persist the selected mood so starfield.js can read it on any page
    localStorage.setItem("active-mood", moodKey);

    // Update local UI state to highlight the selected card
    setActiveMood(moodKey);

    // Notify starfield.js to start transitioning to the new colour theme.
    // starfield.js listens for this event via:
    //   window.addEventListener('mood-change', () => { ... })
    window.dispatchEvent(new CustomEvent("mood-change"));
  }

  function handleAddMood() {
    const problem = addMood(newName, newWhat, newLook);
    setAddError(problem);
    if (!problem) { setNewName(""); setNewWhat(""); setNewLook("default"); }
  }

  // Removing your own mood moves its tasks to Focused.
  function handleRemoveMood(mood: Mood) {
    const count = getTaskCountByMood(mood.name);
    requestDelete(
      count > 0
        ? `Remove the "${mood.name}" mood? Its ${count} ${count === 1 ? "task moves" : "tasks move"} to Focused.`
        : `Remove the "${mood.name}" mood?`,
      () => {
        if (count > 0) saveTasks(loadTasks().map((t) => (t.mood === mood.name ? { ...t, mood: "Focused", updatedAt: new Date().toISOString() } : t)));
        removeMood(mood.name);
        if (activeMood === mood.name) handleMoodSelect("Focused");
      },
    );
  }

  return (
    <div>
      {confirmDialog}
      <h1>Congruence</h1>
      <hr />

      {/* Explanation of what congruence means in this app */}
      <p className="congruence-intro">
        Congruence is the alignment between who you actually are, who you want to be,
        and how you act every day. Within BetterEveryDay, Congruence dynamically matches
        the activities you choose to work on with your energy and focus levels.
      </p>

      {/* Step-by-step how it works */}
      <div className="how-it-works">
        <div className="section-heading">How it works</div>
        <ol>
          <li>Select how you're showing up today.</li>
          <li>BetterEveryDay recommends work that matches your mindset.</li>
          <li>Stay productive with activities designed for that state.</li>
        </ol>
      </div>

      {/* ── Mood state cards ──────────────────────────────────────────── */}
      <div className="state-selection">
        <div className="section-heading">How are you showing up today?</div>

        {/* Hint text to let users know clicking changes the background */}
        <p className="congruence-hint">
          Selecting a mood changes the look of the app. Pick each mood's look under it.
        </p>

        <div className="state-grid">
          {moods.map((mood) => {
            const state = cardFor(mood);

            // Is this card the currently selected mood?
            const isActive = activeMood === mood.name;

            return (
              <div
                key={mood.name}
                className="glass-panel state-card"
                style={{
                  // Highlight the selected card with a coloured border + glow
                  borderColor:  isActive ? state.accentColor : undefined,
                  boxShadow:    isActive
                    ? `0 0 24px ${state.accentGlow}, 0 8px 32px rgba(0,0,0,0.35)`
                    : undefined,
                  transition: "border-color 0.4s, box-shadow 0.4s",
                }}
              >
                {/* Mood name + active indicator dot */}
                <h3 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {mood.name}
                  {/* Small dot shown next to the title when this mood is active */}
                  {isActive && (
                    <span style={{
                      display:      "inline-block",
                      width:        "6px",
                      height:       "6px",
                      borderRadius: "50%",
                      background:   state.accentColor,
                      boxShadow:    `0 0 6px ${state.accentColor}`,
                    }} />
                  )}
                </h3>

                <p>{mood.description || "A mood of your own."}</p>
                <hr />

                {/* Task preview pulled from localStorage task data */}
                <div className="state-preview">
                  <p>
                    <strong>Last Session</strong><br />
                    {getLastWorkedTaskTitle(getTasksByMood(mood.name))}
                  </p>
                  <p>
                    <strong>Ready Tasks</strong><br />
                    {/* 2026-12-16: "1 task", "3 tasks" (was "Task/s"). */}
                    {(() => { const n = getTaskCountByMood(mood.name); return `${n} ${n === 1 ? "task" : "tasks"}`; })()}
                  </p>
                  <p>
                    <strong>Next Task up</strong><br />
                    {getUpcomingTaskTitle(getTasksByMood(mood.name))}
                  </p>
                </div>

                {/* 2026-12-22 (Shaq): the look this mood gives the app. */}
                <label className="state-card__look">
                  <span>Look</span>
                  <select value={mood.visual} onChange={(e) => setMoodVisual(mood.name, e.target.value as VisualKey)}>
                    {LOOKS.map(([key, look]) => <option key={key} value={key}>{look.label}</option>)}
                  </select>
                </label>

                {/*
                  Button click does two things:
                    1. handleMoodSelect → saves mood + fires mood-change event
                    2. Link → navigates to the mood's page
                */}
                <div className="state-card__actions">
                  <Tooltip text={state.tooltip}>
                    <Link to={moodRoute(mood.name)}>
                      <button
                        className="open-btn"
                        onClick={() => handleMoodSelect(mood.name)}
                        style={isActive ? {
                          borderColor: state.accentColor,
                          color:       "rgba(255,255,255,0.95)",
                        } : undefined}
                      >
                        {state.buttonText}
                      </button>
                    </Link>
                  </Tooltip>
                  {!mood.builtIn && (
                    <button type="button" className="state-card__remove" onClick={() => handleRemoveMood(mood)}>Remove</button>
                  )}
                </div>
              </div>
            );
          })}

          {/* 2026-12-22 (Shaq): add a mood of your own. */}
          <div className="glass-panel state-card state-card--new">
            <h3>+ Add a mood</h3>
            <p>Name a way you show up, like "Creative" or "Admin". Put any task in it and pick its look.</p>
            <hr />
            <input value={newName} placeholder="Mood name" aria-label="Mood name" onChange={(e) => setNewName(e.target.value)} />
            <input value={newWhat} placeholder="What it's for (optional)" aria-label="What it's for" onChange={(e) => setNewWhat(e.target.value)} />
            <label className="state-card__look">
              <span>Look</span>
              <select value={newLook} onChange={(e) => setNewLook(e.target.value as VisualKey)}>
                {LOOKS.map(([key, look]) => <option key={key} value={key}>{look.label}</option>)}
              </select>
            </label>
            {addError && <p className="state-card__error">{addError}</p>}
            <div className="state-card__actions">
              <button type="button" className="open-btn" onClick={handleAddMood}>Add the mood</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
