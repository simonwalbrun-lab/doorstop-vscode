---

description: "Task list for 038 Test Report Matrix"
---

# Tasks: Test Report Matrix

**Input**: Design documents from `specs/038-test-report-matrix/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/matrix-cell.md](contracts/matrix-cell.md), [contracts/matrix-api.md](contracts/matrix-api.md), [contracts/notebook-file.md](contracts/notebook-file.md)

**Tests**: Required. Constitution VI/VIII: every FR has a test with a
`# Spec 038 FR-…` (pytest) or `// Spec 038 FR-…` (vscode-test) trace comment
directly above the test function. Write tests first; they must fail before
the implementation task they cover.

**Organization**: by user story; each story phase is shippable alone once
Phase 2 is done.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: different files, no dependency on an unfinished task
- **[Story]**: US1 matrix table, US2 validity, US3 column axes, US4 copy UIDs +
  edit, US5 schema/completion/hover/validation/presets

## Conventions used by every task

- Server tests: new file server/tests/test_matrix.py using the `git_project`
  fixture (T003): a temp Doorstop project inside a temp git repo, with helpers
  `commit(message)`, `tag(name)` and `merge(branch)`, plus the existing
  `client`, `add_document`, `add_item`, `link`, `set_item_text`,
  `set_item_attributes` from server/tests/conftest.py.
- Server requests: run `client.post("/matrix", json={"query": <cell text>, "presets": {}})`;
  check while typing `client.post("/matrix/check", json={"query": <cell text>, "presets": {}})`.
  Response shape and error codes: [contracts/matrix-api.md](contracts/matrix-api.md).
- Cell syntax: [contracts/matrix-cell.md](contracts/matrix-cell.md). Values are
  quoted (`document == "TSPEC"`, `run_date > "1.1.2025"`); the suspect rule is
  `suspect == false`.
- Extension tests: new suites in src/test/filterNotebook.test.ts (existing
  vscode-test label `filterNotebook`, fake server objects as in the existing
  suites, DOM stub for the renderer as in "Batch edit renderer (036)").
- Never `eval`; git only via argument lists (research R2).

---

## Phase 1: Setup

- [X] T001 [P] Contribute language `doorstop-matrix` (no file extensions) and grammar `source.doorstop-matrix` pointing at syntaxes/doorstop-matrix.tmLanguage.json, the setting `doorstop.matrix.presets` (type object, scope `resource`, default `{}`, description "Named matrix cell sections; a cell picks one with `preset: <name>`"), and mime `application/vnd.doorstop.matrix+json` on the existing renderer `doorstop-filter-results` in package.json
- [X] T002 [P] Create syntaxes/doorstop-matrix.tmLanguage.json: `{"scopeName": "source.doorstop-matrix", "patterns": [{"include": "source.yaml"}]}` (research R11)
- [X] T003 [P] Add fixture `git_project` to server/tests/conftest.py: runs `git init`, sets local `user.name`/`user.email`, and yields an object with `root`, `commit(message) -> sha` (`git add -A` + commit), `tag(name)`, `branch(name)`, `checkout(name)`, `merge(name) -> sha` (`--no-ff`); skip-free (git exists on both CI runners)

---

## Phase 2: Foundational (blocks every story)

- [X] T004 Add `MatrixRequest {query: str, presets: dict = {}}` (used by `/matrix` and `/matrix/check`), `MatrixCheckResponse {errors: List[MatrixError]}`, `MatrixError {message: str, line: Optional[int]}`, `MatrixColumn {sha, label, date}`, `MatrixCell {state: Literal["absent","empty","valid","invalid"], value: str, causes: List[str]}`, `MatrixRow {uid, path, text, cells}`, `MatrixHeader {at, axes, rowCount, columnCount, evaluatedAt}`, `MatrixResponse {header: Optional, columns: List, rows: List, editable: bool, errors: List[MatrixError]}` to server/src/doorstop_server/schemas.py (data-model.md)
- [X] T005 Add matching TypeScript types `MatrixResponse`, `MatrixRow`, `MatrixCell`, `MatrixColumn`, `MatrixHeader`, `MatrixError` to src/doorstopTypes.ts
- [X] T006 Refactor `_compile` in server/src/doorstop_server/routers/filters.py to `_compile(node, compare=_compare, extra=None)` (passed down through and/or/not/hasChild/hasParent; `extra` maps virtual attribute names to `fn(item) -> value` and is checked before `_value`), and give every leaf predicate a `source` text attribute (the expression string) for invalid causes (research R6, R7); filter cells call it unchanged — existing server/tests/test_filter.py must stay green
- [X] T007 Create server/src/doorstop_server/routers/matrix.py with git helpers: `git(root, *args) -> str` via `subprocess.run(["git", "-C", root, *args], capture_output=True, text=True, timeout=60, check=False)`; `check_ref(text)` accepting `^[\w./@^~{}-]+$` and rejecting a leading `-`; typed errors `NOT_A_GIT_REPOSITORY` (409), `GIT_NOT_FOUND` (409, on `FileNotFoundError`), `UNKNOWN_REF` (400, names the ref, suggests "use HEAD, a tag (git tag) or a commit hash"), `SHALLOW_HISTORY` (409, suggests `git fetch --unshallow`), `STATE_UNREADABLE` (409) via `DoorstopApiError` (contracts/matrix-api.md); `resolve(ref) -> sha` with `rev-parse --verify <ref>^{commit}`; `project_prefix()` from `rev-parse --show-prefix`
- [X] T008 Add `TreeCache` to server/src/doorstop_server/routers/matrix.py: `get(sha) -> (tree, archive_root)` runs `git archive --format=tar <sha> -- <prefix>`, extracts with `tarfile` into `tempfile.mkdtemp()` rejecting members with absolute paths, `..`, symlinks or hardlinks (constitution IX), builds `doorstop.build(cwd=…, root=…, request_next_number=None)` and loads items; LRU of at most 32 entries deleting the evicted temp folder (`shortcut: fixed size 32, make it a setting if matrices with more columns get rebuilt on every run.`); `clear()` deletes all; Doorstop build errors → `STATE_UNREADABLE` naming the commit
- [X] T009 Add `compile_matrix(text, presets) -> (Matrix, errors)` to server/src/doorstop_server/routers/matrix.py: load with `load_cell` (batch.py), merge `preset` (cell section replaces the preset's section of the same name), check allowed keys `preset, scope, filter, columns, validity, show, edit` / `scope: at` / `columns: tags, merges, commits, hashes, last`, types per contracts/matrix-cell.md "Rules", `columns` and `show` required; compile `filter`/`validity` with T006; collect every error with its 1-based line from `yaml.compose` node marks (YAML syntax errors use `problem_mark`); no git, no tree access
- [X] T010 Add routes to server/src/doorstop_server/routers/matrix.py: `POST /matrix/check` → `{errors}` from `compile_matrix` only (no git, no tree, no `app.state` access), and `POST /matrix` (with errors → `{errors}` and no header/rows); add `"/matrix/check"` to `_UNLOCKED_PATHS` in server/src/doorstop_server/lock.py (constitution I: untriggered background work must not hold the lock); include the router plus `TreeCache.clear()` on shutdown in server/src/doorstop_server/app.py
- [X] T011 Add `matrixCell.ts` in src/matrixCell.ts with `runMatrix(server, cell, signal) -> {success, output}` calling `POST /matrix` with `presets` from `doorstop.matrix.presets` and the `AbortSignal`; errors → `NotebookCellOutputItem.error` with `stack: undefined` listing every message (FR-020); 0 rows → markdown "No item matched the filter"; 0 columns → "No repository state matched columns (axes: …)"; success → JSON output with mime `application/vnd.doorstop.matrix+json`

**Checkpoint**: `POST /matrix/check` answers; nothing is drawn yet.

---

## Phase 3: User Story 1 - See the filtered items across repository states (P1) 🎯 MVP

**Goal**: a matrix cell in a filter notebook shows rows = filtered items at `scope.at`, columns = tagged states, cell = `show` field at that state; output survives save/reopen; new notebooks contain an example matrix cell.

**Independent Test**: fixture with two `release/*` tags; `filter: document == "TSPEC"`, `columns: {tags: "release/*"}`, `show: result` → one row per TSPEC item, one column per tag, values as at each tag.

### Tests for User Story 1

- [X] T012 [P] [US1] Test in server/tests/test_matrix.py: rows are the items matching `filter` at `scope.at` (default HEAD), in Doorstop level order, `text` = first line cut to 60 chars with `…`, `path` = the item file in the working copy; header `at` = HEAD SHA, `rowCount`, `columnCount`, `evaluatedAt` parseable ISO time, `axes` == `["tags release/*"]` (`# Spec 038 FR-002, FR-003, FR-011, FR-012`)
- [X] T013 [P] [US1] Test in server/tests/test_matrix.py: an item whose `result` changes between `release/1.0` and `release/1.1` shows the old value in the first column and the new in the second; `show: executed_at` shows that field (`# Spec 038 FR-006, FR-007`)
- [X] T014 [P] [US1] Test in server/tests/test_matrix.py: item added after `release/1.0` → state `absent`, value `""` at 1.0; item present without the `show` field → state `empty`, value `""` (`# Spec 038 FR-010`)
- [X] T015 [P] [US1] Test in server/tests/test_matrix.py: `scope: {at: release/1.0}` takes rows from that tag, header `at` is its SHA, tags after it are not columns (`# Spec 038 FR-004`)
- [X] T016 [P] [US1] Test in server/tests/test_matrix.py: after two runs `git status --porcelain` is unchanged, `git rev-parse HEAD` and the current branch are unchanged (`# Spec 038 FR-002`)
- [X] T017 [P] [US1] Test in server/tests/test_matrix.py: `uid in ["TSPEC-001", "TSPEC-007"]` in a matrix filter; and in server/tests/test_filter.py the same `in` condition in a filter cell (`# Spec 038 FR-003`)
- [X] T018 [P] [US1] Suite "Matrix notebook file (038)" in src/test/filterNotebook.test.ts: serializer round-trips a `kind: "matrix"` cell as language `doorstop-matrix` with its `output` restored as a `application/vnd.doorstop.matrix+json` output; filter cells still store no output; a file without `output` opens with none (`// Spec 038 FR-001, FR-013`)
- [X] T019 [P] [US1] Suite "Matrix cell run (038)" in src/test/filterNotebook.test.ts: the controller sends `doorstop-matrix` cells to `/matrix` and `yaml` cells to `/filter` in the same notebook; after a successful run the cell metadata holds `matrixOutput` (`// Spec 038 FR-001, FR-002, FR-013`)
- [X] T020 [P] [US1] Suite "Matrix renderer (038)" in src/test/filterNotebook.test.ts: header line shows short SHA, axes, row/column counts, time; one row per item with UID + text; clicking a UID posts `{type: "open", path}`; `absent` and `empty` cells are blank with no colour class (`// Spec 038 FR-002, FR-010, FR-011, FR-012`)
- [X] T021 [P] [US1] Extend suite "New filter notebook template (022 US1)" in src/test/filterNotebook.test.ts: the last cell of `NEW_NOTEBOOK_CELLS` is a `matrix` cell with the R14 example, and a fake `/matrix/check` call for it returns no errors; plus server/tests/test_matrix.py: the R14 example text compiles without errors (`// Spec 038 FR-021` / `# Spec 038 FR-021`)

### Implementation for User Story 1

- [X] T022 [US1] Add `in` to the shared grammar in server/src/doorstop_server/routers/filters.py: `ast.Compare` with one `ast.In`, left a name, right an `ast.List` of literals → true when the value equals one of them; update `_HINT` and specs/022-filter-notebooks/contracts/filter-syntax.md (research R8)
- [X] T023 [US1] Implement tag columns and `last` in server/src/doorstop_server/routers/matrix.py: `git tag --list <pattern> --merged <at>` per pattern (string or list), each tag → its commit, label = tag name; order oldest → newest via `git rev-list --topo-order --reverse <at>`; keep only the newest `last`; date from `git show -s --format=%cI <sha>` (research R4)
- [X] T024 [US1] Implement rows and cells in server/src/doorstop_server/routers/matrix.py: rows from the `scope.at` tree (`TreeCache`) filtered by the compiled `filter`, ordered by document then `sorted(document)`; `text` first line of item text cut to 60 chars + `…`; `path` = project root joined with the item path relative to the archive root; per column: UID not in that tree → `absent`; `show` value missing/empty → `empty`; else `valid` (validity comes in US2), `value` = lists joined with `, `; header per data-model "Matrix result"; check `await request.is_disconnected()` between column builds and stop with `cancelled` (research R13); run tree builds with `run_in_threadpool`
- [X] T025 [US1] Wire matrix cells in src/filterNotebook.ts: `StoredCell.kind` gains `'matrix'` (+ optional `output`); `toCellData` maps it to language `doorstop-matrix` and restores `output` as cell output and metadata `matrixOutput`; `serializeNotebook` writes `kind: 'matrix'` and `output` from metadata for `doorstop-matrix` cells only; `controller.supportedLanguages = ['yaml', 'doorstop-matrix']`; `runCell` dispatches to `runMatrix` by language; `controller.interruptHandler` aborts the running matrix request; after success write metadata with `vscode.NotebookEdit.updateCellMetadata` through a `WorkspaceEdit` (research R10)
- [X] T026 [US1] Append the R14 example matrix cell (research.md R14, text verbatim) to `NEW_NOTEBOOK_CELLS` in src/filterNotebook.ts and add one HELP paragraph about matrix cells; mark spec 022 FR-002 in specs/022-filter-notebooks/spec.md with "Superseded in part by 038 FR-021"
- [X] T027 [US1] Draw the matrix in src/webview/filterResults/renderer.js for mime `application/vnd.doorstop.matrix+json`: header line, table with UID button (posts `open`) + text column, one column per state (label; `title` = SHA and date), cells with class per state; all text escaped/`textContent` only; colours only from `--vscode-*` variables

**Checkpoint**: US1 works end to end with the `tags` axis.

---

## Phase 4: User Story 2 - See which cells are valid (P1)

**Goal**: each present cell is green (valid) or yellow (invalid) at its column's commit; causes only in the tooltip.

**Independent Test**: TSPEC-002's linked item changes after a tag; `validity: suspect == false` → green before, yellow after, tooltip names the suspect link.

### Tests for User Story 2

- [X] T028 [P] [US2] Test in server/tests/test_matrix.py: `validity: suspect == false`; parent text changed after `release/1.1` → TSPEC-002 `valid` at 1.1, `invalid` at 1.2 with cause naming the parent UID; dangling link → `invalid` (`# Spec 038 FR-008, FR-009`)
- [X] T029 [P] [US2] Test in server/tests/test_matrix.py: `run_date > "1.1.2025"` with YAML date and with text `"2025-03-01"` / `"1.3.2025"` → valid; older → invalid; unparsable text → invalid with cause naming the field (`# Spec 038 FR-008`)
- [X] T030 [P] [US2] Test in server/tests/test_matrix.py: `hw_rev >= "1.0"` and `sw_rev != "1.3.5"` with `"1.10"` vs `"1.9"` compared as versions; missing field → invalid with cause "hw_rev missing" (`# Spec 038 FR-008`)
- [X] T031 [P] [US2] Test in server/tests/test_matrix.py: nested `and`/`or`/`not` validity matches hand-computed states; a cell failing two leaves has both in `causes` and a single `invalid` state; no `validity` → every present cell `valid` (`# Spec 038 FR-008, FR-009`)
- [X] T032 [P] [US2] Extend suite "Matrix renderer (038)" in src/test/filterNotebook.test.ts: `valid` and `invalid` cells get distinct classes using `--vscode-*` colours; invalid cell `title` lists every cause on its own line; cell shows only the value (`// Spec 038 FR-009`)

### Implementation for User Story 2

- [X] T033 [US2] Add the matrix comparison in server/src/doorstop_server/routers/matrix.py and pass it as `compare` to `_compile`: quoted literal in form `YYYY-MM-DD` or `D.M.YYYY` vs a `datetime.date` or text in either form → date comparison; two texts matching `^\d+(\.\d+)+$` → tuple-of-int comparison; otherwise the shared `_compare` (research R7)
- [X] T034 [US2] Add virtual attribute `suspect` via `extra` in server/src/doorstop_server/routers/matrix.py: true when any `uid` in `item.links` has `uid.stamp != parent.stamp()` in that column's tree or the parent is missing (same rule as server/src/doorstop_server/routers/tree.py) (research R6)
- [X] T035 [US2] Evaluate `validity` per present cell in server/src/doorstop_server/routers/matrix.py: `valid`/`invalid`; for invalid cells collect each failing leaf as `<source> (<field>: <value>)`, `<field> missing`, or `suspect link to <UID>`
- [X] T036 [US2] Colour and tooltip in src/webview/filterResults/renderer.js: `valid` background from `--vscode-testing-iconPassed`, `invalid` from `--vscode-editorWarning-foreground` (with transparency), `title` = causes joined by newlines, `aria-label` = "<value>, valid|invalid"

**Checkpoint**: US1 + US2 give the full release view.

---

## Phase 5: User Story 3 - Choose the repository states as columns (P1)

**Goal**: four axes (tags, merges, commits, hashes) combined as OR, limited by `last`.

**Independent Test**: fixture with 2 tags, 3 merge commits, 10 commits; one cell per axis gives 2, 3, 10 and the named hashes; `last: 2` leaves 2.

### Tests for User Story 3

- [X] T037 [P] [US3] Test in server/tests/test_matrix.py: `merges: true` → only the merge commits; `commits: true` → every commit reachable from `scope.at`; `hashes: [<short>, <full>]` → those commits; `tags` as list of globs (`# Spec 038 FR-005`)
- [X] T038 [P] [US3] Test in server/tests/test_matrix.py: union of `tags` + `merges` with a tagged merge commit appears once, labelled with the tag, ordered oldest first; `last: 2` keeps the 2 newest; `merges: false` / `commits: false` add nothing (`# Spec 038 FR-005`)
- [X] T039 [P] [US3] Test in server/tests/test_matrix.py: unknown hash → `UNKNOWN_REF` naming it; hash `--output=x` rejected without running git; no axis matches → 200 with `columns: []` (`# Spec 038 FR-005, FR-020`)

### Implementation for User Story 3

- [X] T040 [US3] Implement `merges` (`git rev-list --merges <at>`), `commits` (`git rev-list <at>`), `hashes` (`check_ref` + `resolve` each, used as given) and the union/de-duplication/label rule in server/src/doorstop_server/routers/matrix.py; only the `last` surviving columns are built (research R4)

**Checkpoint**: all P1 stories done.

---

## Phase 6: User Story 4 - Generate a partial run list and edit the items (P2)

**Goal**: copy row UIDs comma-separated; apply `edit:` (incl. `reset`) to ticked rows via batch edit.

**Independent Test**: rows TSPEC-001, TSPEC-007 → Copy → clipboard `TSPEC-001, TSPEC-007`; `edit: [reset]` + Apply → both reset to document defaults.

### Tests for User Story 4

- [X] T041 [P] [US4] Suite "Matrix copy UIDs (038)" in src/test/filterNotebook.test.ts: the renderer's Copy button posts `{type: "copy", uids}` in row order; the handler writes `"TSPEC-001, TSPEC-007"` to `vscode.env.clipboard` and shows an info message (`// Spec 038 FR-014`)
- [X] T042 [P] [US4] Test in server/tests/test_batch.py: `- reset` sets every field of the document's `attributes: defaults:` back to its default (`changed`); document without defaults → `skipped` with reason "document has no attribute defaults"; a matrix cell text as `query` uses its `edit:` (`# Spec 038 FR-015`)
- [X] T043 [P] [US4] Extend suite "Matrix renderer (038)" in src/test/filterNotebook.test.ts: ticks and "Apply to selected" only when `editable`; Apply posts `{type: "apply", query, uids}` of ticked rows (`// Spec 038 FR-015`)

### Implementation for User Story 4

- [X] T044 [US4] In server/src/doorstop_server/routers/batch.py: accept the bare entry `reset` in `compile_edit`; apply it in `plan_item` from `item.document._attribute_defaults` (comment `ponytail: private Doorstop 3.2 API, switch if Doorstop exposes defaults`); `_edit_of` takes `edit:` from a matrix cell (top-level `columns:` key) (research R9)
- [X] T045 [US4] In server/src/doorstop_server/routers/matrix.py set `editable` and in src/matrixCell.ts include `query` in the payload when editable
- [X] T046 [US4] Renderer and handler: "Copy UIDs" button and, when editable, tick boxes + "Apply to selected" in src/webview/filterResults/renderer.js; handle `{type: "copy"}` (validate `uids` is a string array) with `vscode.env.clipboard.writeText(uids.join(', '))` + info message in src/filterNotebook.ts; reuse the existing `apply` handler

---

## Phase 7: User Story 5 - Write cells with schema, completion, hover, validation and presets (P2)

**Goal**: schema-driven hover and completion, squiggles while typing, full check before run, presets by name.

**Independent Test**: empty matrix cell → completion lists every key with description; `columns: {tag: 5}` → squiggle naming `tags`; run → same message, no table, no stack.

### Tests for User Story 5

- [X] T047 [P] [US5] Test in server/tests/test_matrix.py: schemas/doorstop-matrix.schema.json lists exactly the keys `compile_matrix` accepts (top level, `scope`, `columns`) and every key has a non-empty `description` (`# Spec 038 FR-017`)
- [X] T048 [P] [US5] Test in server/tests/test_matrix.py: `POST /matrix/check` reports with line numbers: unknown key (names allowed keys), `last: "x"`, unparsable condition, missing `show`, missing `columns`, YAML syntax error; several errors at once all listed; no response body contains "Traceback"; it answers while another request holds the lock (hold the `SerializeRequestsMiddleware` lock in the test and assert `/matrix/check` still returns) (`# Spec 038 FR-019, FR-020`)
- [X] T049 [P] [US5] Test in server/tests/test_matrix.py: `preset: rel` with presets `{"rel": {"columns": {...}, "show": "result"}}` runs; a cell `show:` replaces the preset's; unknown preset → error listing available names (`# Spec 038 FR-016`)
- [X] T050 [P] [US5] Suite "Matrix authoring (038)" in src/test/filterNotebook.test.ts: hover on each schema key shows its description; completion at top level offers every key, after `show: ` offers field names from the vocabulary, after `preset: ` offers names from `doorstop.matrix.presets`, inside `filter:` after `document == "` offers document prefixes, and `suspect` is offered as an attribute (`// Spec 038 FR-017, FR-018`)
- [X] T051 [P] [US5] Extend suite "Matrix authoring (038)": typing in a `doorstop-matrix` cell sends one debounced (500 ms) `POST /matrix/check` request and sets diagnostics on the reported lines; fixing the text clears them; a run with errors shows an error output without stack (`// Spec 038 FR-019, FR-020`)

### Implementation for User Story 5

- [X] T052 [P] [US5] Create schemas/doorstop-matrix.schema.json (JSON Schema draft-07): `preset`, `scope.at`, `filter`, `columns.{tags,merges,commits,hashes,last}`, `validity`, `show`, `edit` with `description` and `examples` from contracts/matrix-cell.md
- [X] T053 [US5] Hover and diagnostics in src/matrixCell.ts: `registerHoverProvider({language: 'doorstop-matrix'})` reading the key path under the cursor and returning the schema `description` (plain `MarkdownString`, not trusted); diagnostics collection `doorstop-matrix` fed by a 500 ms debounced `POST /matrix/check` request per changed cell; disposables pushed to `context.subscriptions`; registered from `registerFilterNotebook` in src/filterNotebook.ts
- [X] T054 [US5] Completion in src/filterCompletion.ts: register for language `doorstop-matrix` too; keys from the schema at top level and under `scope:`/`columns:`; `show:` → standard + vocabulary attribute names; `preset:` → keys of `doorstop.matrix.presets`; expressions under `filter:`/`validity:` reuse the existing expression suggestions plus `suspect`

---

## Phase 8: Polish & Cross-Cutting

- [X] T055 [P] Add a "Test report matrix" section to README.md (cell example from contracts/matrix-cell.md, axes, validity, presets setting) and an "Unreleased" entry to CHANGELOG.md
- [X] T056 Run `npm run compile`, pylint on server/, `pytest server/tests`, `npm test -- --label filterNotebook`; all green
- [ ] T057 [manual] Walk through quickstart.md scenarios 1–14
- [X] T058 Set **Status** to `Implemented` in specs/038-test-report-matrix/spec.md once T056 passes

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → stories. T006 before T009; T007 before T008; T009 before T010; T004/T005 before T010/T011.
- US1 (Phase 3) first: US2–US5 extend its router, renderer and notebook wiring.
- US2, US3, US4, US5 depend only on US1 and can run in any order or in parallel
  (they touch different functions; US2/US3/US4 share matrix.py, so merge in order if parallel).
- Within a story: tests first (must fail), then implementation in task order.

### Parallel examples

- Phase 1: T001, T002, T003 together.
- US1 tests: T012–T021 together (two files, independent cases).
- US5: T052 alongside T047–T051.

## Implementation Strategy

1. MVP = Phases 1–3 (US1): tagged-release matrix with values, saved output, example cell.
2. Add US2 (validity) → the release-planning view is complete.
3. Add US3 (other axes), then US4 (copy/edit) and US5 (authoring help).
4. Phase 8 before marking the spec Implemented.

## Implementation notes (2026-11-09)

- T047: the schema/server key check lives in the extension suite ("Matrix
  authoring (038)"), not in server/tests: `server/` is a git submodule with
  its own CI and cannot read `schemas/` of this repository. The test pins the
  server's `TOP_KEYS` / `SCOPE_KEYS` / `COLUMN_KEYS` lists.
- T019: dispatch by language is covered through `runMatrix` and the manifest
  check; the controller wiring itself has no headless test.
- T021: the server test also runs the example cell against a real repository
  (analysis finding U1).
- T048: "answers while another request holds the lock" is checked with the
  Server-Timing `wait` of `/matrix/check` next to two slowed, queued requests.
- `DoorstopServer.request` now passes the abort signal for POST too (it was
  dropped), so the cell's stop button cancels a running matrix.
- Tests were written alongside the implementation, not strictly before it.

## Phase 9: Convergence

- [X] T059 List as tooltip causes only conditions whose enclosing `and`/`or`/`not` groups also failed: record each leaf's ancestor groups in `_compile` (server/src/doorstop_server/routers/filters.py) and check them in `_causes` (server/src/doorstop_server/routers/matrix.py); add a test in server/tests/test_matrix.py where `and: [suspect == false, or: [result == "pass", result == "skip"]]` on a suspect item with result `pass` yields only "suspect link to REQ-001" per US2/AC5, FR-009 (partial)
- [X] T060 Skip protected fields in `reset`: drop default names where `hasattr(Item, name)` and not in `SETTABLE_STANDARD` in `_with_defaults` (server/src/doorstop_server/routers/batch.py); test in server/tests/test_batch.py that `defaults: {links: [], result: not_run}` keeps the item's links and resets only `result` per FR-015 (partial)
- [X] T061 Dropped 2026-11-09 (user: keep document, then level; FR-012 reworded) — Sort matrix rows by level across all documents (not document first, then level) in `_rows` (server/src/doorstop_server/routers/matrix.py) — confirm the order with the user first (analysis finding I2) — and extend the row-order assertion in server/tests/test_matrix.py per FR-012 (contradicts)
- [X] T062 Dropped 2026-11-09 (user: no `last:` requirement; FR-005 unchanged) — Stop one cell from blocking the server for minutes: when `commits: true` or `merges: true` is set, require `last:` with at most `CACHE_SIZE` (32) in `compile_matrix` (server/src/doorstop_server/routers/matrix.py), error "add last: (at most 32)" with its line; needs the user's OK because it narrows FR-005; test in server/tests/test_matrix.py per plan R13 / review finding 3 (partial)
- [X] T063 Add a test in server/tests/test_matrix.py that builds an in-memory tar with a symlink, `../x`, an absolute path and one normal file and asserts `_safe_members` keeps only the normal file per Constitution IX / plan T008 (missing)
- [X] T064 Count a `reset` field as changed only when its value differs in `plan_item` (server/src/doorstop_server/routers/batch.py), so an item already at its defaults is `skipped`; test in server/tests/test_batch.py per FR-015 (partial)
- [X] T065 Compare whole numbers as versions when the literal is dotted (`hw_rev >= "9.0"` with value `10` is true) in `matrix_compare` (server/src/doorstop_server/routers/matrix.py); test in server/tests/test_matrix.py per FR-008 (partial)
- [X] T066 Merge the matrix renderer stub (`MatrixStub`, `renderMatrix`) with the batch-edit `render` stub in src/test/filterNotebook.test.ts into one factory taking the output mime per review finding 7 (unrequested)

Convergence notes (2026-11-09): T063's test found that `_safe_members` let a
rooted path (`/abs.yml`, `\rooted.yml`) through on Windows, where
`os.path.isabs` no longer treats rooted paths as absolute; fixed by rejecting an
empty first path part. T061 and T062 were dropped by the user.

Fix (2026-11-16): a project in a subfolder of the repository (project root
`repo/req`) showed no rows: `git archive` ran inside the subfolder with the
pathspec `req/`, which git reads relative to that folder. It now archives the
tree `<sha>:<prefix>` from the repository top. Test:
`test_a_project_in_a_subfolder_of_the_repository`.
