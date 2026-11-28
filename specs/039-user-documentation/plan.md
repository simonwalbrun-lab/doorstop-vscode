# Implementation Plan: User Documentation

**Branch**: `039-user-documentation` | **Date**: 2026-11-20 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/039-user-documentation/spec.md`

## Summary

Write one Markdown user guide, `doc/user-guide.md`, linked from `README.md`: getting started, one section per README feature (how to use + how it behaves), and a full settings table, with screenshots. Reuse the 12 existing images in `media/promotion/`; capture about 6 new ones into the same folder. No code changes.

## Technical Context

**Language/Version**: Markdown (GitHub-flavoured)

**Primary Dependencies**: None

**Storage**: Files: `doc/user-guide.md`, images in `media/promotion/`

**Testing**: Review checklist + two shell one-liners in [quickstart.md](quickstart.md) (documentation-only exemption)

**Target Platform**: GitHub repository page and VS Code Markdown preview

**Project Type**: Documentation for a VS Code extension

**Performance Goals**: N/A

**Constraints**: Images stay out of the `.vsix` (`media/promotion/**` is already in `.vscodeignore`)

**Scale/Scope**: 13 sections, 21 settings, ~6 new screenshots, extension version 0.5.0

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Note |
| --- | --- | --- |
| I. Server is single source of truth | N/A | No code. |
| II. No reinvention of Doorstop | N/A | No code. |
| III. Error handling | N/A | No code. |
| IV. No external dependencies | PASS | Nothing added; plain Markdown. |
| V. Typed, linted, tested | N/A | No TypeScript or Python changes. |
| VI. CI-runnable test per feature | **DEVIATION** | No runtime behaviour to test; see Complexity Tracking. |
| VII. Long-running ops visible | N/A | No operations. |
| VIII. Test per FR | PASS (exemption) | Spec states "Test exemption: documentation-only"; FRs verified by [quickstart.md](quickstart.md). |
| IX. Untrusted repository content | N/A | No code. |
| X. Activation never blocks | N/A | No code. |
| XI. Fast on large projects | N/A | No code. |
| XII. Native, accessible UX | PASS | Every screenshot has alt text (FR-006). |
| Workflow: README / CHANGELOG | PASS | README gets the guide link; CHANGELOG "Unreleased" gets one entry. |

Gate result: PASS with one justified deviation (VI), which the PR must name.

Post-design re-check: unchanged. The design adds one Markdown file and image files.

## Project Structure

### Documentation (this feature)

```text
specs/039-user-documentation/
├── plan.md
├── research.md
├── data-model.md        # structure of the guide
├── quickstart.md        # review checklist + checks
└── tasks.md             # /speckit-tasks
```

No `contracts/`: the guide exposes no interface.

### Source Code (repository root)

```text
doc/user-guide.md        # new: the guide
media/promotion/         # existing 12 images reused; ~6 new NN_<topic>.png
README.md                # add one link to the guide
CHANGELOG.md             # one "Unreleased" entry
```

**Structure Decision**: One guide file under `doc/` (see [research.md](research.md) R1), images in the existing `media/promotion/` folder (R2).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| VI: no CI test | The deliverable is text and images; there is no runtime behaviour. | A CI step running the quickstart checks would only inspect source text, which VI says does not count. |
