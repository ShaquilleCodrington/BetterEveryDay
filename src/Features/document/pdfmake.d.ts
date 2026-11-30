// ======================================================
// pdfmake.d.ts                  (added 2026-11-30)
// ------------------------------------------------------
// pdfmake 0.3 ships without TypeScript types. These cover
// only what exportPdf.ts uses.
// ======================================================

declare module "pdfmake/build/pdfmake" {
    interface CreatedPdf {
        download(fileName?: string): Promise<void>;
        getBlob(): Promise<Blob>;
    }

    interface PdfMake {
        createPdf(definition: unknown): CreatedPdf;
        addVirtualFileSystem(vfs: Record<string, string>): void;
        addFontContainer(container: unknown): void;
        addFonts(fonts: Record<string, Record<string, string>>): void;
    }

    const pdfMake: PdfMake;
    export default pdfMake;
}

declare module "pdfmake/build/standard-fonts/Helvetica" {
    const container: unknown;
    export default container;
}

declare module "pdfmake/build/standard-fonts/Times" {
    const container: unknown;
    export default container;
}
