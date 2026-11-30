// ======================================================
// documentFonts.ts              (added 2026-11-30)
// ------------------------------------------------------
// The curated fonts for right-click formatting, the
// document preview and PDF export.
//
//   Arial            familiar system font
//   Calibri          Microsoft Word's long-time default.
//                    2026-11-30: Calibri itself can't be
//                    bundled, so where it isn't installed
//                    Carlito (its open, same-width twin)
//                    is shown, and the PDF embeds Carlito.
//   Times New Roman  familiar document font
//   Inter            Google font, clean sans (also the
//                    invoice theme's font)
//   Lora             Google font, serif for writing
//   Fraunces         Google font, playful serif
//
// The Google fonts are bundled from @fontsource (OFL), so
// they work offline and in the desktop app. The two
// system fonts use the PDF's built-in Helvetica and
// Times, which look the same.
// ======================================================

import "@fontsource/inter/400.css";
import "@fontsource/inter/400-italic.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/700-italic.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/400-italic.css";
import "@fontsource/lora/700.css";
import "@fontsource/lora/700-italic.css";
import "@fontsource/fraunces/400.css";
import "@fontsource/fraunces/400-italic.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/fraunces/700-italic.css";
// 2026-11-30
import "@fontsource/carlito/400.css";
import "@fontsource/carlito/400-italic.css";
import "@fontsource/carlito/700.css";
import "@fontsource/carlito/700-italic.css";

export interface DocumentFont {
    id: string;
    label: string;
    // CSS font-family for the editor and the preview.
    css: string;
    // The font's name in the PDF (see pdfFonts.ts).
    pdf: string;
}

export const DOCUMENT_FONTS: DocumentFont[] = [
    { id: "arial", label: "Arial", css: "Arial, Helvetica, sans-serif", pdf: "Helvetica" },
    // 2026-11-30
    { id: "calibri", label: "Calibri", css: "Calibri, 'Carlito', sans-serif", pdf: "Carlito" },
    { id: "times", label: "Times New Roman", css: "'Times New Roman', Times, serif", pdf: "Times" },
    { id: "inter", label: "Inter", css: "'Inter', sans-serif", pdf: "Inter" },
    { id: "lora", label: "Lora", css: "'Lora', serif", pdf: "Lora" },
    { id: "fraunces", label: "Fraunces", css: "'Fraunces', serif", pdf: "Fraunces" },
];

// Documents use Inter unless a block says otherwise,
// matching the invoice's Classic theme.
export const DEFAULT_FONT_ID = "inter";

// Sizes offered in the right-click menu, in points.
export const FONT_SIZES = [9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32];

export function findFont(id: string | undefined): DocumentFont {
    return DOCUMENT_FONTS.find(font => font.id === id)
        ?? DOCUMENT_FONTS.find(font => font.id === DEFAULT_FONT_ID)!;
}
