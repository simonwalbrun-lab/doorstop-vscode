# Research: User Documentation (039)

No NEEDS CLARIFICATION items remained in the Technical Context. The decisions below settle the open choices.

## R1 - One file or many

- **Decision**: One file, `doc/user-guide.md`, with a table of contents at the top.
- **Rationale**: 13 sections (getting started, 11 features, settings) of usage + behaviour text fit one page; GitHub and the VS Code Markdown preview generate heading anchors, so the TOC needs no tooling. One file is one link from the README.
- **Alternatives considered**: One file per feature under `doc/user-guide/` - more links to keep in sync, no reader benefit at this size.

## R2 - Where screenshots live

- **Decision**: Reuse the 12 existing images in `media/promotion/` (referenced as `../media/promotion/...`). Put new screenshots in the same folder, named `NN_<topic>.png` continuing the existing numbering (14, 15, ...).
- **Rationale**: 8 of the 11 feature sections already have a fitting screenshot there. `media/promotion/**` is already excluded from the `.vsix` (`.vscodeignore`), so new images do not grow the package. One image folder, not two.
- **Alternatives considered**: `doc/images/` - would duplicate or split the existing images. Spec FR-006 was relaxed from "next to the documentation" to "in the repository" for this reason.

## R3 - Which screenshots are missing

Existing images cover: Overview, Explorer (+ commands, navigation GIF), Canvas, Problems (+ review/clear GIF), Navigation (references, call hierarchy), Editor Integration (autocomplete GIF), Filter Notebooks.

New screenshots needed (one each, minimum per FR-005):

| Section | Shows |
| --- | --- |
| Getting started | The offer to install `doorstop-vscode-server` / first Doorstop view |
| Document View | A document opened as one Markdown file |
| Test Reports | A ticked checkbox and an inserted attachment link in an item |
| Test Report Matrix | A matrix cell result with green/yellow cells |
| Publish | The Publish command / a published PDF or HTML page |
| Settings | The Doorstop settings in the VS Code Settings editor |

- **Rationale**: Captured manually (spec assumption) from the `testdata/regression` project plus whatever a feature needs (a git history for the matrix).

## R4 - Settings section vs README table

- **Decision**: The guide's settings section holds the full list (all 21 settings contributed in `package.json` at 0.5.0, each with default and effect). The README keeps its short table unchanged.
- **Rationale**: FR-008 requires the guide to list every setting; changing the README beyond adding the link is outside the spec.
- **Alternatives considered**: Guide links to README table - fails FR-008 ("list"). Removing the README table - not asked for.

## R5 - Version stamp

- **Decision**: One line under the guide's title: "Written for extension version 0.5.0" (the `package.json` version at writing time). Satisfies FR-009.
