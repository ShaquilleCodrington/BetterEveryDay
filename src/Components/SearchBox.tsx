// ======================================================
// SearchBox.tsx
// ------------------------------------------------------
// 2026-12-22 (Shaq): one search box for every list (Open groups, Task
// List, My Nodes, Chat), so search looks and works the same everywhere.
// matchesText is the shared test: every word typed must appear.
// ======================================================

interface SearchBoxProps
{
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    label: string;
    className?: string;
}

export function matchesText(query: string, ...texts: (string | undefined | null)[]): boolean
{
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return true;
    const hay = texts.filter(Boolean).join(" ").toLowerCase();
    return words.every((word) => hay.includes(word));
}

export default function SearchBox({ value, onChange, placeholder, label, className }: SearchBoxProps)
{
    return (
        <input
            className={`open-search${className ? ` ${className}` : ""}`}
            type="search"
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }}
            aria-label={label}
        />
    );
}
