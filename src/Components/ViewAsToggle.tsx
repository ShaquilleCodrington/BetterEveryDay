// ======================================================
// ViewAsToggle.tsx              (added 2026-11-30)
// ------------------------------------------------------
// "View as: Me / Others" on notebook and journey pages.
// 2026-12-03: the label reads "Viewing as", so it names the view
// you are already in (the highlighted button).
// Others hides your tools and page details (sessions,
// buttons, publish and node bar) so you see the page the
// way someone else would. The text stays editable in
// both views.
// ======================================================

import { Eye, PenLine } from "lucide-react";

export type ViewAs = "me" | "others";

export default function ViewAsToggle({ value, onChange }: {
    value: ViewAs;
    onChange: (value: ViewAs) => void;
}) {
    const options = [
        { value: "me" as const, label: "Me", Icon: PenLine, hint: "Your view, with your tools and page details" },
        { value: "others" as const, label: "Others", Icon: Eye, hint: "How the page looks to someone else. You can still edit the text." },
    ];

    return (
        <div role="group" aria-label="Viewing as" style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
            {/* 2026-12-03: was "View as" */}
            <span style={{ fontSize: "var(--font-size-xs)", opacity: 0.6 }}>Viewing as</span>
            {options.map(({ value: option, label, Icon, hint }) => (
                <button
                    key={option}
                    type="button"
                    title={hint}
                    aria-pressed={value === option}
                    className={value === option ? "btn-primary" : undefined}
                    onClick={() => onChange(option)}
                    style={{ display: "flex", alignItems: "center", gap: "6px", padding: "4px 10px" }}
                >
                    <Icon size={14} aria-hidden="true" /> {label}
                </button>
            ))}
        </div>
    );
}
