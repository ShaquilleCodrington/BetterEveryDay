import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface TooltipProps {
  text: string;
  children: ReactNode;
  // Where the bubble opens relative to the trigger. Defaults to below,
  // since that's clear of the toolbar and most button rows in the app.
  side?: "top" | "bottom" | "left" | "right";
}

// ── Tooltip ──────────────────────────────────────────────────────────────
// Lightweight hover/focus tooltip. Wraps a single child (usually a button)
// and shows a small glass-styled bubble near it. Doesn't rely on the
// native `title` attribute so it can match the rest of the app's visual
// language and show up instantly rather than after the browser's delay.
export default function Tooltip({ text, children, side = "bottom" }: TooltipProps) {
  const [visible, setVisible] = useState(false);

  // 2026-12-04: a bubble that would run off the left or right edge of the
  // window (e.g. the sidebar buttons at the far left) slides back in.
  const bubble = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    if (!visible || !bubble.current) {
      setShift(0);
      return;
    }

    const margin = 8;
    const rect = bubble.current.getBoundingClientRect();
    const left = rect.left - shift;
    const right = rect.right - shift;

    setShift(
      left < margin ? margin - left
        : right > window.innerWidth - margin ? window.innerWidth - margin - right
        : 0,
    );
  }, [visible, text]);

  return (
    <span
      className="tooltip-wrapper"
      // 2026-12-21 (Shaq): on phones a tap left the bubble stuck on screen
      // (a tap counts as hover and focus). Now only a mouse pointing at it,
      // or moving to it with the keyboard, shows it.
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setVisible(true); }}
      onPointerLeave={() => setVisible(false)}
      // 2026-12-22 (Shaq): a click puts the bubble away, so it never sits
      // over the menu or pop-up the click just opened.
      onPointerDown={() => setVisible(false)}
      onFocus={(e) => { if ((e.target as HTMLElement).matches?.(":focus-visible")) setVisible(true); }}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          ref={bubble}
          className={`tooltip-bubble tooltip-${side}`}
          role="tooltip"
          style={shift ? { marginLeft: shift } : undefined}
        >
          {text}
        </span>
      )}
    </span>
  );
}
