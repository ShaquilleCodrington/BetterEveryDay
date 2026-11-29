// ======================================================
// HueRing.tsx                    (moved here 2026-11-29)
// ------------------------------------------------------
// The color wheel from the Appearance page, unchanged,
// so the Nodes screen can use the same one.
// ======================================================

// ── Colour wheel (hue ring SVG) ───────────────────────────────────────────
export default function HueRing({ hue, onChange, size = 160 }: {
  hue: number;
  onChange: (h: number) => void;
  size?: number;
}) {
  const cx = size / 2;
  const outerR = size / 2;
  const innerR = outerR * 0.62;

  function handleInteraction(e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>) {
    const svg = e.currentTarget.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
    const dx = clientX - (svg.left + cx);
    const dy = clientY - (svg.top + cx);
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < innerR * 0.8 || dist > outerR + 10) return;
    let angle = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
    if (angle < 0) angle += 360;
    onChange(Math.round(angle) % 360);
  }

  // Draw 360 conic gradient segments as SVG arcs
  const segments = 60;
  const paths: string[] = [];
  for (let i = 0; i < segments; i++) {
    const a1 = (i / segments) * 360;
    const a2 = ((i + 1) / segments) * 360;
    const toRad = (d: number) => (d - 90) * (Math.PI / 180);
    const x1o = cx + outerR * Math.cos(toRad(a1));
    const y1o = cx + outerR * Math.sin(toRad(a1));
    const x2o = cx + outerR * Math.cos(toRad(a2));
    const y2o = cx + outerR * Math.sin(toRad(a2));
    const x1i = cx + innerR * Math.cos(toRad(a1));
    const y1i = cx + innerR * Math.sin(toRad(a1));
    const x2i = cx + innerR * Math.cos(toRad(a2));
    const y2i = cx + innerR * Math.sin(toRad(a2));
    const h = (a1 + a2) / 2;
    paths.push(
      `<path d="M${x1o},${y1o} A${outerR},${outerR} 0 0,1 ${x2o},${y2o} L${x2i},${y2i} A${innerR},${innerR} 0 0,0 ${x1i},${y1i} Z" fill="hsl(${h},90%,55%)" />`
    );
  }

  // Selector handle
  const selRad = (hue - 90) * (Math.PI / 180);
  const handleR = (outerR + innerR) / 2;
  const hx = cx + handleR * Math.cos(selRad);
  const hy = cx + handleR * Math.sin(selRad);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ cursor: "crosshair", userSelect: "none", touchAction: "none" }}
      onMouseDown={handleInteraction}
      onMouseMove={e => { if (e.buttons === 1) handleInteraction(e); }}
      onTouchStart={handleInteraction}
      onTouchMove={handleInteraction}
      dangerouslySetInnerHTML={{
        __html:
          paths.join("") +
          // inner mask circle (transparent hole)
          `<circle cx="${cx}" cy="${cx}" r="${innerR * 0.98}" fill="transparent" />` +
          // selector dot
          `<circle cx="${hx}" cy="${hy}" r="7" fill="hsl(${hue},90%,60%)" stroke="#fff" stroke-width="2" style="filter:drop-shadow(0 0 4px rgba(0,0,0,0.6))" />`,
      }}
    />
  );
}