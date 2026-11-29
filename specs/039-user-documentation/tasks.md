---

description: "Task list for the user documentation"
---

# Tasks: User Documentation

**Input**: Design documents from `/specs/039-user-documentation/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

**Tests**: None. The spec states "Test exemption: documentation-only" (Constitution VIII); every FR is verified by [quickstart.md](quickstart.md). The Principle VI deviation is justified in [plan.md](plan.md) and must be named in the PR.

**Organization**: All writing tasks edit the same file, `doc/user-guide.md`, so they are not marked [P]. Screenshot tasks write separate image files and are [P]. Screenshots need a human and are marked `[manual]`; they do not block `Implemented` (Development Workflow).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 = how to use (P1), US2 = how it behaves (P2)

## Conventions for every task

- Section layout per [data-model.md](data-model.md): heading (same name as in `README.md`), 1–2 sentence intro, screenshot(s), `### How to use` (numbered steps), `### How it behaves`.
- Images are referenced from `doc/user-guide.md` as `![<alt text>](../media/promotion/<file>)`. Alt text describes what the image shows, never empty (FR-006).
- Facts come only from the sources in the table below: read the README subsection, then the listed specs' `spec.md` (user stories + FRs), and the source code where a spec is unclear. Do not document behaviour that is not in those sources. Superseded FRs (`Superseded by ...`) are not documented.
- Steps name the exact UI element, command palette title (`Doorstop: ...`, take titles from `package.json` `contributes.commands`), context-menu entry or key binding (FR-003).
- "How it behaves" states: what the feature shows; whether it changes files on disk and which (item `.yml`/`.md`, `.doorstop.yml`, `.doorstop.skip`, `assets/`, `*.doorstop.json`, notebook file, published output) or that it changes nothing; what the extension does automatically (background checks, refresh, prompts) (FR-004).
- Write for a user, not a developer: no source file names, no server internals beyond "the Doorstop server the extension starts".

### Sources per section

| Section | README heading | Specs to read | Existing images (`media/promotion/`) | New image (`media/promotion/`) |
| --- | --- | --- | --- | --- |
| Getting started | Quick Start, Requirements | 001, 016, 029, 026 | `01_overview.png` | `14_getting_started.png` |
| Explorer | Explorer | 002, 003, 004, 010, 017, 021, 031 | `08_explorer_view.png`, `07_explorer_commands.png`, `06-treeview-navigation.gif` | - |
| Document View | Document View | 019, 030 | - | `15_document_view.png` |
| Canvas | Canvas | 007, 008, 011, 015, 025 | `00_canvas_with_ghost.gif` | - |
| Problems & Quick Fixes | Problems & Quick Fixes | 013, 014, 032 | `09_problem_report.png`, `08_review_and_clear.gif` | - |
| Navigation & Traceability | Navigation & Traceability | 006, 009, 018 | `10_editor_in_editor_references.png`, `11_reference_call_entry_point.png`, `12_refence_call.png` | - |
| Editor Integration | Editor Integration | 005, 034, 037 | `05_autocomplete.gif` | - |
| Test Reports: Checkboxes and Attachments | Test Reports: Checkboxes and Attachments | 035 | - | `16_test_report.png` |
| Filter Notebooks | Filter Notebooks | 022, 036 | `13_filter_view.png` | - |
| Test Report Matrix | Test Report Matrix | 038 | - | `17_test_report_matrix.png` |
| Publish | Publish | 024, 027, 028; `doc/publish-pdf.md` | - | `18_publish.png` |
| Settings | Settings | 020; `package.json` `contributes.configuration` | - | `19_settings.png` |

---

## Phase 1: Setup

**Purpose**: Create the guide with its fixed outline.

- [X] T001 Create `doc/user-guide.md` with `# Doorstop for VS Code - User Guide`, directly below it the line `Written for extension version 0.5.0` (FR-009, value from `package.json` `version`), then `## Contents` with a bullet list of links to every section below, then empty `##` headings in this order: Getting started, Explorer, Document View, Canvas, Problems & Quick Fixes, Navigation & Traceability, Editor Integration, Test Reports: Checkboxes and Attachments, Filter Notebooks, Test Report Matrix, Publish, Settings (FR-002). Link anchors use GitHub's heading slug rules (e.g. `#problems--quick-fixes`, `#test-reports-checkboxes-and-attachments`).

**Checkpoint**: Outline exists; every Contents link jumps to its heading in the VS Code Markdown preview.

---

## Phase 2: User Story 1 - Learn how to use a feature (Priority: P1) 🎯 MVP

**Goal**: Every feature section has an intro, screenshot(s) and numbered "How to use" steps.

**Independent Test**: Pick any feature section, follow only its steps in a workspace opened on `testdata/regression`, and reach the described result ([quickstart.md](quickstart.md) rows 1–3, 5).

### Screenshots for User Story 1 (`[manual]`)

Capture in VS Code with the extension installed and a workspace on `testdata/regression` (for the matrix, a git repository with at least two tagged commits of test-spec items). Light default theme, window about 1600×1000, crop to the relevant area.

- [ ] T002 [P] [US1] `[manual]` Capture a document opened via **Open as document**, showing several items as one Markdown file, save as `media/promotion/15_document_view.png`
- [ ] T003 [P] [US1] `[manual]` Capture an item's text with one ticked checkbox and an inserted attachment link after a paste, save as `media/promotion/16_test_report.png`
- [ ] T004 [P] [US1] `[manual]` Capture a `doorstop-matrix` notebook cell and its result with green and yellow cells and one tooltip open, save as `media/promotion/17_test_report_matrix.png`
- [ ] T005 [P] [US1] `[manual]` Capture the Publish entry in the **Commands** view with its format choice (HTML/LaTeX/PDF) open, save as `media/promotion/18_publish.png`

### Writing for User Story 1

- [X] T006 [US1] Write intro, images and `### How to use` for **Explorer** in `doc/user-guide.md`: open the Doorstop view; add, derive, review, link, clear suspect on an item; disable/enable a document with the eye button; use the **Commands** view (Create, Reorder, Import, Export, Publish); **Generate Status Report**
- [X] T007 [US1] Write intro, image `15_document_view.png` and `### How to use` for **Document View** in `doc/user-guide.md`: open a document/section/filter result as a document; edit; `Ctrl+S`; **+ New item below**; delete an item; inline Review/Derive/Link/`F12`; show extra header fields via `doorstop.documentView.fields`
- [X] T008 [US1] Write intro, image and `### How to use` for **Canvas** in `doc/user-guide.md`: *Doorstop: New Diagram*; add, create linked, remove items; create and remove links; ghost preview; grid/hierarchical layout; reopen a `*.doorstop.json`
- [X] T009 [US1] Write intro, images and `### How to use` for **Problems & Quick Fixes** in `doc/user-guide.md`: read problems in the Problems panel; **Do Review** and **Clear Suspect Link(s)** via `Ctrl+.`; **Refresh**; cycle **Automatic** / **On demand** / **Off** with the eye button
- [X] T010 [US1] Write intro, images and `### How to use` for **Navigation & Traceability** in `doc/user-guide.md`: `F12` to a linked item, `Shift+F12` references, call hierarchy up- and downstream
- [X] T011 [US1] Write intro, image and `### How to use` for **Editor Integration** in `doc/user-guide.md`: derive via CodeLens; link autocomplete; quick entry from value lists / date-time / used values; hover preview; YAML header folding
- [X] T012 [US1] Write intro, image `16_test_report.png` and `### How to use` for **Test Reports: Checkboxes and Attachments** in `doc/user-guide.md`: tick/untick `[ ]`; paste a file or screenshot; Shift+drag; object storage setup incl. *Doorstop: Set Object Storage Credentials* and the Garage values from the README
- [X] T013 [US1] Write intro, image and `### How to use` for **Filter Notebooks** in `doc/user-guide.md`: *Doorstop: New Filter Notebook*; write and run a filter with a group and an operator; `order:`; open matches as document; batch edit with `edit:`, row selection and **Apply to selected**
- [X] T014 [US1] Write intro, image `17_test_report_matrix.png` and `### How to use` for **Test Report Matrix** in `doc/user-guide.md`: add a `doorstop-matrix` cell; `filter`, `columns`, `validity`, `show`, `scope`; run it; **Copy UIDs**; `edit:`; presets via `doorstop.matrix.presets`
- [X] T015 [US1] Write intro, image `18_publish.png` and `### How to use` for **Publish** in `doc/user-guide.md`: publish one document or all as HTML, LaTeX, PDF; link to `publish-pdf.md` for CI
- [X] T016 [US1] Add the link `[User Guide](doc/user-guide.md)` to `README.md`: one sentence under `## Quick Start` ("Full instructions: User Guide") and in the `## Links` line (FR-001)

**Checkpoint**: [quickstart.md](quickstart.md) rows 1, 2, 3, 5 pass for the 10 feature sections; the image check prints only the not-yet-captured US2 files, if any.

---

## Phase 3: User Story 2 - Understand how the toolset behaves (Priority: P2)

**Goal**: Every feature section explains its behaviour; getting started and settings are complete.

**Independent Test**: For one feature, read "How it behaves", perform the action, and check the UI and `git status` match the text ([quickstart.md](quickstart.md) rows 4, 6, 7 and the settings check).

### Screenshots for User Story 2 (`[manual]`)

- [ ] T017 [P] [US2] `[manual]` Capture the first start on a folder without the server package: the offer to install `doorstop-vscode-server` and the Doorstop view, save as `media/promotion/14_getting_started.png`
- [ ] T018 [P] [US2] `[manual]` Capture the VS Code Settings editor filtered to `doorstop`, save as `media/promotion/19_settings.png`

### Writing for User Story 2

- [X] T019 [US2] Write **Getting started** in `doc/user-guide.md` (FR-007): prerequisites (VS Code ≥ 1.97, Python extension, Python ≥ 3.9, `doorstop-vscode-server` ≥ 0.4.0, Node.js ≥ 18 only for PDF); first start (select interpreter, accept the install offer, open the Doorstop view, **Create Document** on an empty folder); what runs automatically (the extension starts a local Doorstop server; progress notification for operations longer than 1 s); images `01_overview.png` and `14_getting_started.png`
- [X] T020 [US2] Add `### How it behaves` to **Explorer**, **Document View** and **Canvas** in `doc/user-guide.md` (FR-004), e.g. disabling a document writes `.doorstop.skip` and skips it in validation; `Ctrl+S` in a document view writes only changed items; deletions ask first; the canvas is saved as a `*.doorstop.json` and link changes are written to the items
- [X] T021 [US2] Add `### How it behaves` to **Problems & Quick Fixes**, **Navigation & Traceability** and **Editor Integration** in `doc/user-guide.md` (FR-004), e.g. checks run in the background on save and don't block editing; quick fixes write the review stamp / link stamps into the item file; navigation and hover change nothing on disk
- [X] T022 [US2] Add `### How it behaves` to **Test Reports**, **Filter Notebooks**, **Test Report Matrix** and **Publish** in `doc/user-guide.md` (FR-004), e.g. attachments land in the document's `assets` folder or object storage; batch edit asks to confirm counts and writes the items; the matrix reads past commits from git without touching the working copy and is saved with the notebook; publish writes output files only
- [X] T023 [US2] Write **Settings** in `doc/user-guide.md` (FR-008): image `19_settings.png`, then a table `Setting | Default | Effect` with one row for each of the 21 properties in `package.json` `contributes.configuration` (default from `default`, effect from `description`/`markdownDescription`, plain language)

**Checkpoint**: Both automatic checks in [quickstart.md](quickstart.md) print nothing.

---

## Phase 4: Polish

- [X] T024 Add an entry under "Unreleased" in `CHANGELOG.md`: "User guide with screenshots: `doc/user-guide.md`"
- [X] T025 Run both automatic checks in [quickstart.md](quickstart.md) from the repo root (Git Bash) and fix every reported line in `doc/user-guide.md`
- [X] T026 Walk the review table rows 1–7 in [quickstart.md](quickstart.md) against `doc/user-guide.md` and the rendered VS Code Markdown preview; fix gaps
- [ ] T027 `[manual]` Have a person new to the extension complete Getting started and one feature section; record the time in [quickstart.md](quickstart.md) row 8 (SC-002)
- [ ] T028 Set `**Status**: Implemented` in `specs/039-user-documentation/spec.md`

---

## Phase 5: Detail pages (FR-010)

Each page: `## How it works`, `## Examples`, `## Reference`; facts only from the listed specs and the server/extension code; images reused from `media/promotion/`.

- [X] T029 [P] Write `doc/object-storage.md` from spec 035 (spec, data-model, contracts/user-interface.md, quickstart Garage/MinIO steps) and `src/attachments.ts`; image `16_test_report_2.gif`
- [X] T030 [P] Write `doc/filters.md` from spec 022 `contracts/filter-syntax.md`, spec 036 FRs and `contracts/batch-edit.md`, and `reset` from spec 038; image `13_filter_view.png`
- [X] T031 [P] Write `doc/test-report-matrix.md` from spec 038 (FRs, `contracts/matrix-cell.md`, research R1/R3/R4/R12) and `schemas/doorstop-matrix.schema.json`; image `17_test_report_matrix.png`
- [X] T032 Add a "More details" link to each page in the Attachments, Filter Notebooks and Test Report Matrix sections of `doc/user-guide.md`
- [X] T033 Run the automatic checks in [quickstart.md](quickstart.md) over `doc/user-guide.md` and the three pages

---

## Dependencies & Execution Order

- T001 → everything else.
- US1 (T002–T016) and US2 (T017–T023) both need only T001; they touch different sections of the same file, so run their writing tasks one after another, not in parallel.
- Within a story, a writing task may reference its new image before the `[manual]` capture exists; the image check in T025 then lists it as missing until it is captured.
- Polish (T024–T028) after both stories.

### Parallel opportunities

- Screenshot tasks T002–T005, T017, T018 run in parallel with each other and with any writing task.
- T024 (`CHANGELOG.md`) and T016 (`README.md`) can run in parallel with writing tasks in `doc/user-guide.md`.

## Implementation Strategy

1. **MVP**: T001 + US1 (T002–T016) - a usable how-to guide with screenshots, linked from the README.
2. **Increment**: US2 (T017–T023) - behaviour, getting started, settings.
3. **Close**: Polish (T024–T028).
