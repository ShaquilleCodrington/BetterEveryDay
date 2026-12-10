// ======================================================
// SortControl.tsx
// ------------------------------------------------------
// The Sort button and its menu (Task List, Journeys,
// Notebooks).
//
// 2026-12-09 (Shaq): the button fills its space, so it
// can share a line with Rename. The menu opens on a click
// of Sort, stays open while you pick a field and a
// direction, and closes when you click anywhere else (or
// press Escape). Styles moved to Css/notebook-journey.css
// so they follow light and dark mode.
// ======================================================
import { useEffect, useRef, useState } from "react";
import { useSmoothScroll } from "../Data/useSmoothScroll";


export type SortDirection = "asc" | "desc";

export interface SortFieldOption
{
    value: string;
    label: string;
}

interface SortControlProps
{
    fields: SortFieldOption[];
    currentField: string;
    currentDirection: SortDirection;
    onChange: (field: string, direction: SortDirection) => void;
}


export default function SortControl(
{
    fields,
    currentField,
    currentDirection,
    onChange,

}: SortControlProps)
{
    const [isOpen, setIsOpen] = useState(false);
    const smoothScroll = useSmoothScroll();
    const rootRef = useRef<HTMLDivElement>(null);

    // Any click outside the control (or Escape) puts the menu away.
    useEffect(() =>
    {
        if (!isOpen) return;
        const onPointerDown = (event: PointerEvent) =>
        {
            if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) =>
        {
            if (event.key === "Escape") setIsOpen(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () =>
        {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [isOpen]);

    const directions: { value: SortDirection; label: string }[] = [
        { value: "asc", label: "Ascending" },
        { value: "desc", label: "Descending" },
    ];

    return (
        <div ref={rootRef} className="sort-control">
            <button
                type="button"
                className={`sort-control__button${isOpen ? " sort-control__button--open" : ""}`}
                aria-expanded={isOpen}
                onClick={() => setIsOpen(!isOpen)}
            >
                Sort
            </button>

            <div
                aria-hidden={!isOpen}
                className={`sort-control__menu${isOpen ? " sort-control__menu--open" : ""}`}
                style={smoothScroll ? undefined : { transition: "none" }}
            >
                <div className="sort-control__column">
                    {fields.map((field) => (
                        <button
                            key={field.value}
                            type="button"
                            tabIndex={isOpen ? 0 : -1}
                            className={`sort-control__option${field.value === currentField ? " sort-control__option--on" : ""}`}
                            onClick={() => onChange(field.value, currentDirection)}
                        >
                            {field.label}
                        </button>
                    ))}
                </div>

                <div className="sort-control__divider" />

                <div className="sort-control__column">
                    {directions.map((direction) => (
                        <button
                            key={direction.value}
                            type="button"
                            tabIndex={isOpen ? 0 : -1}
                            className={`sort-control__option${currentDirection === direction.value ? " sort-control__option--on" : ""}`}
                            onClick={() => onChange(currentField, direction.value)}
                        >
                            {direction.label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
