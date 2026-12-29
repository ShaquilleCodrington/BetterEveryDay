// ======================================================
// TimerCase.tsx                (added 2026-12-29 (Shaq))
// ------------------------------------------------------
// The engraved case around the timer's face, drawn like a
// pocket watch. Two thick gold rings (the outer one a
// twisted rope, the inner one reeded) hold a band of
// acanthus scrollwork: a dark gold stem that waves round
// the case, coils curling off it, lobed acanthus leaves in
// polished silver rimmed in gold, and silver flowers where
// the stems meet.
//
// 2026-12-29 (Shaq): real relief, like carved marble
// (V&A O173573) and chased silver. A height map is built
// for every part (petals that cup and overlap, leaves with
// a raised rim, a hollow, a midrib and a curled tip,
// tapering stems, a twisted rope and a reeded ring) and lit
// once as polished metal, with a matte punched ground. The
// result is a picture (art/case.webp); the scripts that
// make it are art/render-case.py and art/render-parts.py.
//
// Studied from real pieces (Victoria and Albert Museum):
// a silver calendar watch c.1660-70 (O114506) for the
// coiled stems, de Moelder's "Proper Ornaments to be
// Engrav'd on Plate" 1694 (O78209) for the leaf shapes and
// the ribbed rim, a gold watch c.1765-70 (O112994) for the
// reeded gold bands and the vine round the bezel, a silver
// pair-case watch c.1700 (O77399) and a chased silver
// coaster 1820-21 (O238783) for the silver depth. No one
// piece is copied.
//
// It is one image, sharp up to about 800px wide on a
// high-density screen, and the CSS keeps it on its own
// layer, so the ticking face never makes it redraw. It is
// stretched over the whole case (a little wider than tall),
// so the rings follow its edge; the face sits inside the
// inner gold ring.
// ======================================================
import caseArt from "./art/case.webp";

export default function TimerCase()
{
    return <img className="floating-timer-case" src={caseArt} alt="" aria-hidden="true" draggable={false} />;
}
