# ZIN Convert — deterministic file agent

## Public surface

- Page: `/convert`
- Conversion endpoint: `POST /api/file-agent/convert` (multipart `file` + `target`)
- Closed registry: `GET /api/file-agent/convert`
- Shared route list: `src/file-agent/formats.ts`
- Executing functions: `src/file-agent/engine.ts`
- Trilingual copy: `src/file-agent/copy.ts`
- Page-specific CSS prefix: `zcv-`

There is no free-form prompt and no model call. Consequently `routeChatComplete` is not involved: the visitor chooses a file and one target from 72 explicit source→target rows. The response headers name the executed function (`x-file-agent-tool`), the fidelity note, the actual output extension and, when relevant, the computed number of pages/sheets/slides.

## Engines

- `sharpRaster`: PNG/JPG/WEBP re-encoding and SVG rasterisation.
- `canvasImagePdf`: one computed PDF page from an image.
- `pdfjsRaster`: real PDF page rendering; multiple pages become a ZIP.
- `pdfjsText`: existing PDF text layer only; no OCR.
- `officeOxideModern`: real binary DOC→DOCX, XLS→XLSX and PPT→PPTX.
- `officeOxideText`: Office text/Markdown/sanitised HTML extraction.
- `sheetjsWorkbook`: workbook values to CSV/JSON/XLSX; multi-sheet CSV becomes a ZIP.
- `canvasTextPdf`: repaginated PDF with embedded font, selectable text and computed page numbers.
- `docxTextDocument`: new DOCX from extracted text.
- `officeOxideTextPresentation`: new PPTX slides from extracted text.
- `structuredTextMarkup`: validated text/Markdown/CSV/JSON transformations.

Not advertised: modern Office→legacy Office, bitmap→SVG vectorisation, OCR, formula recalculation, macro execution, or exact visual reproduction of an Office layout.

## Runtime and deployment

The route is Node-only. `office-oxide`, `koffi`, `@napi-rs/canvas`, `sharp` and `pdfjs-dist` are external server packages in `next.config.ts`. The route's file trace includes the Office native library, PDF CMaps/standard fonts and `public/fonts/plex-arabic-bold.ttf`.

Office modernisation needs an output path. It uses a unique directory under the OS temporary directory and removes that directory in `finally`, including on failure. No converted file is added to a library or database.

Application limits are defined once in `formats.ts`: 8 MiB input, 40 MiB output, 1,000,000 text characters, 100 document pages/text blocks, 40 PDF-rendered pages and 40 million image pixels. Production also has a best-effort per-instance limit of 20 conversion requests per 10 minutes per address.

## Verification

Local full gate (executes every advertised route and reopens the output):

```bash
npm run audit:file-agent
```

Clean-Chromium interaction gate (real uploads, downloads, French/English/Arabic, RTL and mobile):

```bash
npx playwright install chromium
npx playwright install-deps chromium
npm run audit:file-agent:browser
```

Production smoke (one route per engine plus all three legacy modernisations and negative controls, below the public rate cap):

```bash
BASE_URL=https://luxora-studio-blush.vercel.app SMOKE=1 npm run audit:file-agent
BASE_URL=https://luxora-studio-blush.vercel.app npm run audit:file-agent:browser
```

The real legacy Office fixtures and their source URLs are documented in `scripts/fixtures/file-agent/README.md`. The HTTP gate also covers renamed bytes, unsupported targets, nested JSON, a blank scanned-style PDF, invalid UTF-8/JSON, missing targets, oversized input, multi-page image ZIPs and multi-sheet CSV ZIPs. It fails on a missing function header, invalid output signature, empty Office/PDF/image output, an unreadable download or a falsely successful negative control.
