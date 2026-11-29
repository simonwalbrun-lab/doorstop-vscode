# Implementation Plan: Test Report Matrix

**Branch**: `038-test-report-matrix` | **Date**: 2026-11-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/038-test-report-matrix/spec.md`

## Summary

A new cell kind, `doorstop-matrix`, in the existing filter notebooks. The
server gets one endpoint, `POST /matrix`: it compiles the cell (reusing the
spec 022 filter compiler and the spec 036 edit compiler), resolves the four column
axes (tags, merges, commits, hashes) with git, reads past commits
with `git archive` into temp folders, builds a Doorstop tree per commit
(cached by SHA), and returns rows × columns with a value and a validity state
per cell. The extension adds the cell language, runs matrix cells through the
existing controller, draws the table in the existing renderer, stores the
result in cell metadata so it survives save/reopen, and adds schema-driven
hover, completion and debounced validation. "Apply to selected" reuses
`POST /batch`; `reset` is a new batch operation.

## Technical Context

**Language/Version**: TypeScript on the VS Code Extension API (`engines.vscode
^1.97.0`); Python ≥ 3.9 (server)

**Primary Dependencies**: VS Code API, FastAPI, Doorstop 3.2, PyYAML; git CLI
(already needed for any history). No new packages.

**Storage**: filter notebook file (cell text + matrix result); temp folders for
past commits (deleted on cache eviction and shutdown)

**Testing**: pytest `server/tests/test_matrix.py` (new, temp git repo built in
the fixture), `test_filter.py` (`in`), `test_batch.py` (`reset`, matrix
query); vscode-test label `filterNotebook` (`src/test/filterNotebook.test.ts`)

**Target Platform**: VS Code desktop, local server, Windows + Linux CI

**Project Type**: VS Code extension + local Python server

**Performance Goals**: one request per run (XI); a re-run of an unchanged
matrix reuses cached trees; validation debounced 500 ms. No numeric target in
the spec.

**Constraints**: never touch working copy, index or branch; read-only; no
stack traces; git refs from cell text never reach a shell or an option slot

**Scale/Scope**: 1 new server router (~300 lines), small changes to
`filters.py`, `batch.py`, `schemas.py`, `app.py`; extension: 1 new module
(~250 lines), changes to `filterNotebook.ts`, `filterCompletion.ts`,
`doorstopTypes.ts`, renderer, `package.json`; 1 schema file

## Constitution Check

| Principle | Status | How |
| --- | --- | --- |
| I. Server is source of truth | PASS | Cell parsing, git access, tree builds and validity all in the server; the extension only sends text and draws. A run (`POST /matrix`) is a read-only request under the lock. The debounced check while typing is background work and does not take the lock: `POST /matrix/check` is in `_UNLOCKED_PATHS` and only parses the request text (no git, no tree, no shared state). Cancellation point: between two column builds, reason "user cancelled" (notebook interrupt → client disconnect) (R13). |
| II. No reinvention | PASS | Past states are real Doorstop trees (`doorstop.build`); suspect = Doorstop link stamp vs `stamp()`; levels sorted by Doorstop; `reset` uses Doorstop's document attribute defaults (private `_attribute_defaults`, marked `ponytail:`) (R1, R6, R9). |
| III. Error handling | PASS | Typed errors `NOT_A_GIT_REPOSITORY`, `GIT_NOT_FOUND`, `UNKNOWN_REF`, `SHALLOW_HISTORY`, `STATE_UNREADABLE`, `INVALID_FILTER`; every message has cause + way out; no traceback (contracts/matrix-api.md). |
| IV. No unjustified dependencies | PASS | None. git CLI via `subprocess` instead of GitPython (R1, R2). |
| V. Typed, linted, tested | PASS | `npm run compile`, pylint; tests against a real temp Doorstop project in a real temp git repo. |
| VI. CI-runnable test | PASS | `test_matrix.py` creates its git repo and commits in the fixture; git exists on both CI runners. |
| VII. Long-running visible | PASS (exempt) | Runs inside a notebook cell, which shows its own running indicator and an interrupt button. |
| VIII. FR → test trace | PASS | See Test coverage; tests carry `# Spec 038 FR-…` / `// Spec 038 FR-…`. |
| IX. Untrusted content | PASS | git via argument list, refs validated and never starting with `-`; tar members checked to stay inside the temp folder (no `..`, no absolute paths, no links); renderer escapes all text, tooltips via `title`; webview message types validated. |
| X. Activation never blocks | PASS | Language, schema and providers registered synchronously in `registerFilterNotebook`; diagnostics collection and debounce timer disposed via `context.subscriptions`. |
| XI. Fast on large projects | PASS | 1 request per run, 1 per debounced validation; completion uses the existing cached vocabulary; per-SHA tree cache; blocking tree builds in the thread pool. |
| XII. Native, accessible UX | PASS | Notebook + existing renderer; colours from `--vscode-*` variables (`testing.iconPassed`, `editorWarning.foreground` backgrounds); cells keyboard-focusable with the state in `aria-label`; "Copy UIDs" is a button. |

Post-design re-check: no violations. Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/038-test-report-matrix/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── matrix-cell.md
│   ├── matrix-api.md
│   └── notebook-file.md
└── tasks.md            # /speckit-tasks
```

### Source Code

```text
server/src/doorstop_server/
├── routers/matrix.py      # NEW: compile_matrix(), git helpers, tree cache, columns, cells, POST /matrix
├── routers/filters.py     # `in` operator; _compile(node, compare=…) and extra attributes hook
├── routers/batch.py       # `reset`; _edit_of accepts a matrix cell
├── schemas.py             # MatrixRequest, MatrixResponse, MatrixError, …
├── app.py                 # include matrix router; clear tree cache on shutdown
└── lock.py                # `/matrix/check` added to _UNLOCKED_PATHS
server/tests/
├── conftest.py            # git_project fixture (temp project + git init + commits/tags)
├── test_matrix.py         # NEW
├── test_filter.py         # `in`
└── test_batch.py          # reset, matrix query

schemas/doorstop-matrix.schema.json   # NEW: keys, descriptions, examples
syntaxes/doorstop-matrix.tmLanguage.json  # NEW: includes source.yaml

src/
├── matrixCell.ts          # NEW: runMatrix(), output <-> metadata, hover, debounced validation
├── filterNotebook.ts      # kind "matrix" in serializer; controller dispatch by language; example cell; copy message
├── filterCompletion.ts    # matrix keys/values, suspect, preset names
├── doorstopTypes.ts       # Matrix* types
├── webview/filterResults/renderer.js  # matrix table, colours, tooltips, Copy UIDs, ticks for edit
└── test/filterNotebook.test.ts        # matrix suites
package.json               # languages, grammars, setting doorstop.matrix.presets, renderer mime
```

**Structure Decision**: flat modules like every feature. Matrix logic gets its
own router so `filters.py` stays the shared expression compiler; matrix UI
lives in `matrixCell.ts` and is wired in from `filterNotebook.ts`, which owns
the notebook type and controller.

## Design notes

- `compile_matrix(text, presets) -> Matrix | list[Error]` is pure (no git, no
  tree); `POST /matrix/check` stops there and runs outside the lock (R11). Line numbers come from
  `yaml.compose` node marks of the offending key.
- `filters._compile(node, compare=_compare, extra=None)`: the matrix passes a
  date/version-aware `compare` and `extra={"suspect": fn(item, tree)}`;
  filter cells call it unchanged (R7).
- Leaf conditions record their source text so `invalid` cells can list the
  failed ones (R6).
- `TreeCache.get(sha) -> Tree` wraps `git archive` + safe tar extract +
  `doorstop.build`; LRU 32. `shortcut: fixed size 32, make it a setting if
  matrices with more columns get rebuilt on every run.`
- Columns (only the `last` N are built), then cells; `await request.is_disconnected()`
  between column builds (R13).
- Extension `runMatrix` aborts the request on cell interrupt
  (`controller.interruptHandler` → `AbortController`), writes the output and
  `NotebookEdit.updateCellMetadata(..., {matrixOutput})` (R10).
- Spec 022 FR-002 gets "Superseded in part by 038 FR-021"; filter-syntax
  contract gets `in` (R8, R14).

## Test coverage

| Test (file → case) | FRs |
| --- | --- |
| test_matrix → rows = filter at `scope.at`, sorted by level, text cut to 60 + `…`, path in working copy | 002, 003, 004, 012 |
| test_matrix → each axis alone: tags (glob, list), merges, commits, hashes; union de-duplicated oldest→newest; `last` | 005 |
| test_matrix → cell uses the item as at its column (changed value per tag) | 006, 007 |
| test_matrix → validity: `suspect == false`, quoted date (ISO and d.m.yyyy), version `"1.10" > "1.9"`, nested and/or/not; causes listed | 008, 009 |
| test_matrix → absent vs empty states | 010 |
| test_matrix → header fields | 011 |
| test_matrix → `/matrix/check`: unknown key with line, bad type, unknown preset lists names, missing show/columns; answers while another request holds the lock | 017, 019, 020 |
| test_matrix → preset merge, cell section replaces preset section | 016 |
| test_matrix → not a git repo, unknown ref, ref starting with `-` rejected; no traceback in any error body | 020 |
| test_matrix → working copy, index and HEAD unchanged after runs (`git status --porcelain`, `rev-parse HEAD`) | 002 |
| test_matrix → schema file keys == server-accepted keys; every key has a description | 017 |
| test_filter → `in` in filter cells | 003 |
| test_batch → `reset` with and without document defaults; matrix cell as batch query | 015 |
| filterNotebook → serializer round-trip of matrix cell + output; filter cells store none | 001, 013 |
| filterNotebook → controller runs `doorstop-matrix` cells via `/matrix`, yaml cells via `/filter` | 001, 002 |
| filterNotebook → renderer: colours per state, tooltip causes, UID click posts open, Copy posts uids, ticks only when editable | 009, 010, 012, 014, 015 |
| filterNotebook → copy handler writes `a, b` to clipboard | 014 |
| filterNotebook → hover shows schema description; completion offers keys, field names, presets, prefixes | 017, 018 |
| filterNotebook → diagnostics appear from `/matrix/check` errors after debounce; error output has no stack | 019, 020 |
| filterNotebook → new notebook contains the example matrix cell, which compiles (`/matrix/check` → no errors) | 021 |

## Complexity Tracking

None.
