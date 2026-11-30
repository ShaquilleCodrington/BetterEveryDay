// ======================================================
// pdfFonts.ts                   (added 2026-11-30)
// ------------------------------------------------------
// The font files the PDF embeds. Loaded only when a PDF
// is exported (exportPdf.ts imports this on demand), so
// they don't add to the app's normal load.
//
// The Google fonts come from the same @fontsource files
// the app displays, so the PDF matches the preview. They
// are inlined, so export works offline and in the desktop
// app. Arial and Times New Roman use the PDF's built-in
// Helvetica and Times.
// ======================================================

import helvetica from "pdfmake/build/standard-fonts/Helvetica";
import times from "pdfmake/build/standard-fonts/Times";

import interRegular from "@fontsource/inter/files/inter-latin-400-normal.woff?inline";
import interBold from "@fontsource/inter/files/inter-latin-700-normal.woff?inline";
import interItalic from "@fontsource/inter/files/inter-latin-400-italic.woff?inline";
import interBoldItalic from "@fontsource/inter/files/inter-latin-700-italic.woff?inline";
import loraRegular from "@fontsource/lora/files/lora-latin-400-normal.woff?inline";
import loraBold from "@fontsource/lora/files/lora-latin-700-normal.woff?inline";
import loraItalic from "@fontsource/lora/files/lora-latin-400-italic.woff?inline";
import loraBoldItalic from "@fontsource/lora/files/lora-latin-700-italic.woff?inline";
import frauncesRegular from "@fontsource/fraunces/files/fraunces-latin-400-normal.woff?inline";
import frauncesBold from "@fontsource/fraunces/files/fraunces-latin-700-normal.woff?inline";
import frauncesItalic from "@fontsource/fraunces/files/fraunces-latin-400-italic.woff?inline";
import frauncesBoldItalic from "@fontsource/fraunces/files/fraunces-latin-700-italic.woff?inline";
// 2026-11-30: Calibri's open, same-width twin.
import carlitoRegular from "@fontsource/carlito/files/carlito-latin-400-normal.woff?inline";
import carlitoBold from "@fontsource/carlito/files/carlito-latin-700-normal.woff?inline";
import carlitoItalic from "@fontsource/carlito/files/carlito-latin-400-italic.woff?inline";
import carlitoBoldItalic from "@fontsource/carlito/files/carlito-latin-700-italic.woff?inline";

// "data:font/woff;base64,AAAA" -> "AAAA"
const base64 = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(",") + 1);

const files = {
    Inter: [interRegular, interBold, interItalic, interBoldItalic],
    Lora: [loraRegular, loraBold, loraItalic, loraBoldItalic],
    Fraunces: [frauncesRegular, frauncesBold, frauncesItalic, frauncesBoldItalic],
    // 2026-11-30
    Carlito: [carlitoRegular, carlitoBold, carlitoItalic, carlitoBoldItalic],
};

const STYLES = ["normal", "bold", "italics", "bolditalics"] as const;

export const standardFonts = [helvetica, times];

// File name -> base64 contents, for pdfmake's virtual file system.
export const fontFiles: Record<string, string> = Object.fromEntries(
    Object.entries(files).flatMap(([name, urls]) =>
        urls.map((url, index) => [`${name}-${STYLES[index]}.woff`, base64(url)])));

// Font name -> the file for each style.
export const embeddedFonts: Record<string, Record<string, string>> = Object.fromEntries(
    Object.keys(files).map(name => [name, Object.fromEntries(
        STYLES.map(style => [style, `${name}-${style}.woff`]))]));
