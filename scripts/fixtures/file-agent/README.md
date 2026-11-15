# Fixtures ZIN Convert

Small synthetic Office files used by `scripts/audit_file_agent.mjs`. They contain no personal data and are never used as application content.

## Legacy binary Office (real OLE files, not renamed OOXML)

Source: Constructicon repository, `scripts/data/legacy_office_724b/`, fetched from the `main` branch on 2026-11-06.

- `legacy.doc`: `synthetic-word97.doc`, Word 97 binary fixture.
- `legacy.xls`: `synthetic-numbers.xls`, Excel 97 binary fixture.
- `legacy.ppt`: `synthetic-ppt97.ppt`, PowerPoint 97 binary fixture.

Source URLs:

- https://github.com/hooptiej/Constructicon/blob/main/scripts/data/legacy_office_724b/synthetic-word97.doc
- https://github.com/hooptiej/Constructicon/blob/main/scripts/data/legacy_office_724b/synthetic-numbers.xls
- https://github.com/hooptiej/Constructicon/blob/main/scripts/data/legacy_office_724b/synthetic-ppt97.ppt

## Modern OOXML

Source: `hchouTW/doc_searcher`, `tests/sample_files/`, fetched from the `main` branch on 2026-11-06. These are synthetic contract, financial and presentation samples. The XLSX fixture has two sheets, which exercises the multi-sheet CSV → ZIP path.

- https://github.com/hchouTW/doc_searcher/blob/main/tests/sample_files/sample_contract.docx
- https://github.com/hchouTW/doc_searcher/blob/main/tests/sample_files/sample_financial.xlsx
- https://github.com/hchouTW/doc_searcher/blob/main/tests/sample_files/sample_presentation.pptx

The audit creates its own PNG/JPG/WEBP/SVG, two-page text PDF, blank scanned-style PDF, TXT, Markdown, CSV and JSON fixtures at run time. It reopens generated files and also includes renamed-byte, unsupported-target, nested-JSON and no-text negative controls.
