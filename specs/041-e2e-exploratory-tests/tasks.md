---

description: "Task list for spec 041: end-to-end UI tests with recorded AI exploration"
---

# Tasks: End-to-End UI Tests with Recorded AI Exploration

**Input**: Design documents from `specs/041-e2e-exploratory-tests/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: REQUIRED (Constitution VI and VIII). Every test sits in the new Playwright suite `e2e/tests/`. The CI job `e2e` (T011) runs it. Each test starts with `// Spec 041 FR-NNN, …` and checks runtime behaviour. Write the tests first and see them fail before implementing.

**Story order**: US1 (P1) → US3 (P2) → US2 (P2). US2's MCP server is a thin wrapper over US1's API and US3's step script, as the plan's build order says.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2 or US3 from spec.md

---

## Phase 1: Setup

**Purpose**: dependencies, config, and the spike that confirms the driver.

- [X] T001 Add the dev dependencies `@playwright/test@1.64.0` (same pin as `media/pdf-export/package.json`) and `yaml` to `package.json` with `npm install -D`. Add the scripts `"test:e2e": "playwright test -c e2e"` and `"pretest:e2e": "npm run compile"`. Change `"lint"` to `eslint src e2e` and `"check-types"` to `tsc --noEmit && tsc -p e2e --noEmit`.
- [X] T002 [P] Add `"include": ["src"]` to the root `tsconfig.json`, so `rootDir: src` ignores `e2e/`. Create `e2e/tsconfig.json`: `module`/`moduleResolution` `nodenext`, `target ES2022`, `strict`, `noEmit`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `types: ["node"]`, include `**/*.ts`. Check that `npm run compile-tests` still emits the same `out/` files as before.
- [X] T003 [P] Add `e2e/runs/`, `e2e/.cache/`, `playwright-report/` and `test-results/` to `.gitignore`.
- [X] T004 Create `e2e/playwright.config.ts`: `testDir: 'tests'`, `workers: 1`, `retries: 0`, `fullyParallel: false`, `timeout: 5 * 60_000`, `use: { screenshot: 'only-on-failure', trace: 'retain-on-failure' }`, reporter `list` plus `html` (open: `never`).
- [X] T005 **Spike (gate)** in `e2e/tests/spike.spec.ts`:
  - Download VS Code with `downloadAndUnzipVSCode(process.env.E2E_VSCODE_VERSION ?? 'stable')` from `@vscode/test-electron`.
  - Install `ms-python.python` with the VS Code CLI (`resolveCliArgsFromVSCodeExecutablePath`) into a temp `--extensions-dir`.
  - Copy `testdata/regression` to a temp folder.
  - `_electron.launch` VS Code with `--extensionDevelopmentPath=<repo>`, a fresh `--user-data-dir` whose `User/settings.json` sets `python.defaultInterpreterPath` to `E2E_PYTHON`, `--disable-workspace-trust`, `--locale en`, and the temp folder.
  - Wait for the toast "Doorstop server is ready.", then print the ARIA snapshot of the `doorstop.treeView` tree.

  Run it on Windows locally and on ubuntu-latest under `xvfb-run -a` (a temporary CI step is fine). Record the results in `specs/041-e2e-exploratory-tests/research.md` under R1/R2:
  - the Linux flags needed (`--no-sandbox`, `--disable-gpu`?);
  - the `ms-python.python` version that installs on 1.97.0 and on stable (also when it delegates to `ms-python.vscode-python-envs`);
  - the time to copy the extensions folder.

  **If `_electron` cannot drive VS Code, stop here and re-plan with WebdriverIO + `wdio-vscode-service`.** Delete `spike.spec.ts` once T009 covers it.

**Checkpoint**: the driver is confirmed on both OSes.

---

## Phase 2: Foundational (blocks all stories)

**Purpose**: a fresh, ready VS Code with the real server, for every test (FR-001, FR-002, FR-003, FR-017).

- [X] T006 Create `e2e/harness/config.ts` with:
  - timeouts: launch-to-ready 120 s, action target 5 s, settle poll 200 ms with a 10 s maximum;
  - the per-version `ms-python.python` pins from T005;
  - the user settings from research R3: `workbench.startupEditor: none`, `update.mode: none`, `extensions.autoUpdate: false`, `extensions.autoCheckUpdates: false`, `telemetry.telemetryLevel: off`, `window.menuStyle: custom`, `window.dialogStyle: custom`, `files.simpleDialog.enable: true`, `workbench.reduceMotion: on`, `http.proxy: http://127.0.0.1:9`, `http.noProxy: ["127.0.0.1", "localhost"]`, `workbench.tips.enabled: false`, `python.defaultInterpreterPath`;
  - env handling: `E2E_PYTHON` is required, and when it is missing the run fails with a message naming the variable. `E2E_VSCODE_VERSION` defaults to `stable`. (No `E2E_VSIX`: the plan allowed dev path *or* VSIX; the dev path is enough.)
- [X] T007 Create `e2e/harness/globalSetup.ts` and register it as `globalSetup` in `e2e/playwright.config.ts` (left out in T004 until the file exists). Download VS Code for `E2E_VSCODE_VERSION` (cached in `.vscode-test/`). When `e2e/.cache/extensions-<version>/` is missing, install `ms-python.python@2026.10.0` into it, uninstall `ms-python.vscode-pylance` and `ms-python.debugpy`, then delete every folder that `extensions.json` does not list, plus `.obsolete` (research R2; take the code from `e2e/tests/spike.spec.ts`).
- [X] T008 [P] Write `e2e/tests/launch.spec.ts` (fails until T009/T010). It needs four tests:
  - (a) `// Spec 041 FR-001, FR-002`: the run is ready, and the tree shows the root document `workspace` (rows are labelled by folder name, research R1) and `ARCH`, `EMPTY`, `MD` from the real server; values contain `<workspace>`, never the temp path.
  - (b) `// Spec 041 FR-003` (SC-004): check `REQ-001.yml` exists, delete `REQ-001.yml` in the run's workspace copy (UI actions only arrive in US1; FR-003 is about the copy), then start a new run and check `REQ-001.yml` exists again. Afterwards, `testdata/regression` must have the same file list and contents as before the test.
  - (c) `// Spec 041 FR-003`: the fixture name `../x` is rejected with a message, and so is an unknown fixture name.
  - (d) `// Spec 041 FR-017`: the run's `settings.json` holds the dead `http.proxy`, and the extension still reaches its local server.
- [X] T009 Implement `e2e/harness/launch.ts`: `launch(fixture: string): Promise<Run>` and `close(run, failed: boolean)`, following [data-model.md](data-model.md) "Run" and research R3. The details:
  - Validate the fixture name: it must match `^[a-z0-9-]+$`, `testdata/<name>` must exist, and a `.doorstop.yml` must be in it or below.
  - Make a temp dir with `workspace/` (a copy of the fixture), `user-data/User/settings.json` (from config), and `extensions/` (a copy of the cache).
  - `_electron.launch` with `--extensionDevelopmentPath=<repo>`, `--user-data-dir`, `--extensions-dir`, `--locale en`, `--disable-workspace-trust`, `--skip-welcome`, `--skip-release-notes`, (no extra Linux flags needed, T005).
  - Set the window size to 1280×800 through `electronApp.evaluate`.
  - The run is ready when the "Doorstop server is ready." toast has appeared and the `doorstop.treeView` tree has at least one row. Then run "Notifications: Clear All Notifications". Fail after 120 s.
  - Read the allowlist `run.commands` from `package.json` `contributes.commands`.
  - On close, close the app, then delete the temp dir with a loop that retries `fs.rmSync` every 2 s for up to 30 s (a Python process holds the folder for about 3 s on Windows, research R1). If the test failed, keep the dir and print its path instead.
- [X] T010 Create `e2e/harness/fixture.ts`: `export const test = base.extend<{ run: Run }>`, which launches `regression` (overridable via `test.use({ fixture })`) and closes with `testInfo.status !== testInfo.expectedStatus` as `failed`.
- [X] T011 Add the job `e2e` to `.github/workflows/ci.yml`. The existing jobs stay unchanged.
  - Matrix: `os: [ubuntu-latest, windows-latest]` × `vscode: ['1.97.0', stable]`, with `fail-fast: false`.
  - Steps:
    1. checkout with `submodules: true`
    2. setup-node 24 with npm cache
    3. setup-python 3.12, `id: py`
    4. `pip install -e ./server`
    5. `npm ci`
    6. on Linux, `xvfb-run -a npm run test:e2e`; on Windows, `npm run test:e2e`
  - Env: `E2E_VSCODE_VERSION: ${{ matrix.vscode }}` and `E2E_PYTHON: ${{ steps.py.outputs.python-path }}`.
  - Upload `playwright-report/` with `if: failure()`.

**Checkpoint**: `npm run test:e2e -- launch` passes locally and in all four CI jobs.

---

## Phase 3: User Story 1: Scripted end-to-end tests through the real UI (P1) 🎯 MVP

**Goal**: tests operate every listed surface and check UI text and item files (FR-004 to FR-008).

**Independent Test**: `tree.spec.ts` adds an item through the context menu. The new item then shows in the tree, and its file exists on disk.

### Tests for User Story 1 (write first, see them fail)

Each test below gets its trace comment and uses the `run` fixture and `expectObservation` (T025). Where a label or lens title is not known in advance, observe the area first and write the test against what the real extension shows. Never guess.

- [X] T012 [P] [US1] `e2e/tests/tree.spec.ts`. `// Spec 041 FR-004, FR-005, FR-006, FR-008`: `tree.expand` `[workspace]`, `tree.select` `[workspace, REQ-001]`, then `tree.contextMenu` on `workspace` with the add-item entry (`doorstop.add`). Observe `tree` (shows `REQ-011`) and `file` `REQ-011.yml` (exists, `active: true`). Observe `tree` right after the action without any wait and get the settled result (FR-006). `// Spec 041 FR-007`: `expectObservation` with a wrong expected value rejects, and its message contains the step number, the expected text and the actual text.
- [X] T013 [P] [US1] `e2e/tests/commands.spec.ts`. `// Spec 041 FR-004, FR-005, FR-008`: `command.run` with a Doorstop command that opens a quick pick, then `quickpick.pick`. Next, a command with an input box (`input.type`). Then a command that asks for a modal confirmation (`dialog.pick`). Observe `quickInput`, `notifications` and the affected `file`. `key.press` `Escape` closes an open quick pick.
- [X] T014 [P] [US1] `e2e/tests/codelens.spec.ts`. `// Spec 041 FR-004, FR-005, FR-008`: item files show no review lens; the review CodeLenses are in the Document View (spec 019). Open it for `workspace`, observe `codelens` (`REQ-002 | Open item | Review | …`), `codelens.click` "Review" on REQ-002's separator line; `file` `REQ-002.yml` then has a non-null `reviewed`.
- [X] T015 [P] [US1] `e2e/tests/hover.spec.ts`. `// Spec 041 FR-004, FR-005, FR-008`: `editor.open` `children/ARCH/ARCH-001.yml`, `hover.open` on `REQ-001` in its `links:` entry, and the `hover` observation contains the text of REQ-001.
- [X] T016 [P] [US1] `e2e/tests/editor.spec.ts`. `// Spec 041 FR-004, FR-005, FR-008`: `editor.open` `REQ-002.yml`, `editor.type` new text into the `text:` line, `editor.save`. The `editor` observation shows the text, and `file` `REQ-002.yml` contains it.
- [X] T017 [P] [US1] `e2e/tests/documentView.spec.ts`. `// Spec 041 FR-004, FR-005, FR-008`: the Document View is a text editor (`doorstop-document` scheme), not a webview. Open it through the tree context menu ("Open as document"), observe `editor` (`# REQ-001`, `## REQ-002`, …), `editor.type` at the end of REQ-002's text, `editor.save`; `file` `REQ-002.yml` shows the change.
- [X] T018 [P] [US1] `e2e/tests/diagram.spec.ts`. `// Spec 041 FR-004, FR-005, FR-008`: `editor.open` `diagram.doorstop.json`; `webview` shows the controls and the legend `ARCH EMPTY MD REQ`. Nodes are drawn on a canvas with no accessible names, so the click goes to "Show Headings", which then reads "Hide Headings".
- [X] T019 [P] [US1] `e2e/tests/notebook.spec.ts`. `// Spec 041 FR-004, FR-005, FR-008`: `command.run` `doorstop.newFilterNotebook` (cell 0 is Markdown help), `notebook.editCell` 1 with `uid == "REQ-001"`, `notebook.runCell` 1; `notebookOutput` shows "1 item matched", REQ-001 and no other REQ item.

### Implementation for User Story 1 (all in `e2e/harness/api.ts` unless named)

- [X] T020 [US1] Define the `Action` and `Observation` types exactly as in [contracts/actions.md](contracts/actions.md), as discriminated unions on `kind` / `area`. Add the error helpers that produce `not allowed: <reason>`, `target not found: <what>` and `crashed: <message>`.
- [X] T021 [US1] Implement `observe(run, observation)` for all ten areas in contracts/actions.md, with research R4 locators:
  - `tree` is the ARIA snapshot of the `doorstop.treeView` tree.
  - `editor` is the `.view-lines` text, with non-breaking spaces normalized.
  - `codelens` is the `.codelens-decoration` texts, top to bottom.
  - `hover` is the visible `.monaco-hover`.
  - `notifications` is the toast container.
  - `quickInput` and `menu` are the open widgets, or `''` when closed.
  - `webview` is the tab with `title` → `iframe.webview.ready` → `#active-frame` body.
  - `notebookOutput` is all outputs of the visible notebook (they are keyed by cell id, not index).
  - `file` reads `run.dir/workspace/<path>`. It returns the content, or for a folder its sorted names, one per line, with folders ending in `/`.

  Normalize every value to `\n`. **Settle**: read every 200 ms and return when two consecutive reads are equal and no `.monaco-progress-container.active` is visible. Otherwise throw `<area> did not settle within 10 s`.
- [X] T022 [US1] Implement `perform(run, action)` for `tree.expand`, `tree.select`, `tree.contextMenu` (with and without `entry`), `menu.pick`, `command.run` (Command Palette → type the command's title → Enter), `quickpick.pick`, `input.type` (+Enter), `dialog.pick`, and `key.press`. Each target waits 5 s, then fails with `target not found: …`. A closed window or page becomes `crashed: <message>`.
- [X] T023 [US1] Implement `perform` for `editor.open` (Quick Open with the relative path), `editor.type` (with optional 1-based `line`/`column` via Go to Line), `editor.save`, `codelens.click` (by title, optional line) and `hover.open` (mouse over the position).
- [X] T024 [US1] Implement `perform` for `webview.click` and `webview.type` (`getByRole(role, { name })` inside the webview frame chain from T021) and for `notebook.editCell` and `notebook.runCell`.
- [X] T025 [US1] Add `expectObservation(run, observation, expected)` to `e2e/harness/fixture.ts`. It keeps a per-test step counter. On a mismatch it throws `step <n> (<area>): expected … actual …` with both full values (FR-007).

**Checkpoint**: T012 to T019 pass locally and in CI. US1 is shippable as the MVP.

---

## Phase 4: User Story 3: Replay a recorded run and keep it as a regression test (P2)

**Goal**: step scripts in YAML, replay that compares only `check: true`, and `e2e/recorded/` running as regression tests (FR-011 format, FR-012, FR-013 marking, FR-014, FR-015).

**Independent Test**: the sample script replays green. A changed check fails and names the step. A changed information value still passes.

### Tests for User Story 3 (write first)

- [X] T026 [P] [US3] `e2e/tests/script.spec.ts` (no VS Code). It has four tests:
  - `// Spec 041 FR-011`: parse → write → parse round-trips a script with multi-line `|` values.
  - `// Spec 041 FR-013`: a missing `check` reads as `false`.
  - `// Spec 041 FR-014`: `compare` returns the first differing `check: true` observation (step, ref, recorded, actual) and ignores `check: false` differences.
  - `// Spec 041 FR-011`: an invalid script (`version: 2`, a bad fixture name, an unknown action kind, a bad ref like `s0.o1`) is rejected with `<file>:<line>: <message>`.
- [X] T027 [P] [US3] `e2e/tests/replay.spec.ts`. Copy `e2e/recorded/add-item.yaml` (T031) to temp variants and replay each. There are five tests:
  - `// Spec 041 FR-012`: the unchanged script passes.
  - `// Spec 041 FR-014`: a changed `check: true` value fails, and the message names `step <n>`, the recorded value and the actual value.
  - `// Spec 041 FR-014`: a changed `check: false` value passes.
  - `// Spec 041 FR-014`: an action whose target is renamed fails with `target not found`.
  - `// Spec 041 FR-014`: a step recorded with `error:` whose action now succeeds fails.
- [X] T028 [P] [US3] `e2e/tests/recorded.spec.ts`. `// Spec 041 FR-015`: glob `e2e/recorded/*.yaml`, or `process.env.E2E_SCRIPTS` when it is set. Generate one `test(<file name>)` per file that calls `replay`. Validation errors fail that file's test only.

### Implementation for User Story 3

- [X] T029 [US3] Implement `e2e/harness/script.ts`: the `StepScript` / `Step` / `Observation` / `Finding` types from [data-model.md](data-model.md), plus `readScript(file)` and `writeScript(file, script)` with the `yaml` package. The rules from [contracts/step-script.md](contracts/step-script.md):
  - "`version` must be `1`";
  - "`fixture` must match `^[a-z0-9-]+$` and exist under `testdata/`";
  - "`action` must be a valid action";
  - "`check` defaults to `false` when missing";
  - refs are "`s<step>.o<observation>`, both 1-based";
  - errors are reported as `<file>:<line>: <message>` from the parser's position;
  - multi-line values are written as `|` block scalars with `\n`;
  - `writeScript` writes to a temp file and renames it.
- [X] T030 [US3] Implement `replay(file, testInfo)` and `compare(...)` in `e2e/harness/script.ts`, following the five replay steps in contracts/step-script.md:
  - validate before launching;
  - launch `fixture`;
  - perform each action, applying the `error` rules both ways;
  - re-read every observation and compare only `check: true` (exact string);
  - on the first difference, throw with the recorded/actual diff.

  Always attach the actual script via `testInfo.attach('actual.yaml', …)`.
- [X] T031 [US3] Write `e2e/recorded/add-item.yaml` by hand, using the T012 flow (fixture `regression`). It needs two kinds of observation:
  - `check: true` on `tree` and on `file REQ-011.yml`;
  - one `check: false` `notifications` observation.

  Fill the values by running it once and copying the actual script from the attachment.

**Checkpoint**: T026 to T028 pass, and `npm run test:e2e -- recorded --repeat-each=20` passes 20/20 (SC-002).

---

## Phase 5: User Story 2: AI agent explores and reports findings (P2)

**Goal**: an MCP server with exactly `act`, `observe` and `report_finding` over the same API, which records each run as a step script (FR-009, FR-010, FR-011, FR-013).

**Independent Test**: `mcp.spec.ts` drives the server like an agent would: it lists the tools, acts, observes, reports a finding, kills the server, and replays the script that is left.

### Tests for User Story 2 (write first)

- [X] T032 [P] [US2] `e2e/tests/restrictions.spec.ts`. `// Spec 041 FR-009`: `perform` rejects each of the following with `not allowed: …` and opens nothing:
  - `command.run` `workbench.action.terminal.new`;
  - `key.press` `Control+Backquote`;
  - `editor.open` `../../package.json`;
  - an absolute path.

  `observe` `file` `../../package.json` is rejected the same way.
- [X] T033 [P] [US2] `e2e/tests/mcp.spec.ts`. Spawn `node e2e/mcp/server.ts --fixture regression --goal "test"` and talk newline-delimited JSON-RPC over stdio. The tests:
  - `// Spec 041 FR-009`: after `initialize`, `tools/list` returns exactly `act`, `observe` and `report_finding`, and an unknown method returns error `-32601`.
  - `// Spec 041 FR-011, FR-013`: run `act` (the add-item context menu), `observe` `tree` (→ `s1.o1`) and `observe` `file` (→ `s1.o2`). The script file named on stderr has one step with two `check: false` observations.
  - `// Spec 041 FR-010, FR-013`: `report_finding` with `checks: ["s1.o1"]` sets `check: true` on `s1.o1` only, and `findings[0]` has the description and the checks. An unknown ref returns `isError: true` and records nothing.
  - `// Spec 041 FR-011, FR-012`: read the script while the server still runs (it is rewritten atomically after every call, so a stopped run leaves a valid script); after the run it passes `replay`. A hard kill is not used: on Windows it would orphan VS Code and the Python server.

### Implementation for User Story 2

- [X] T034 [US2] Add the restrictions to `e2e/harness/api.ts` (research R5):
  - `command.run` only for IDs in `run.commands`;
  - `key.press` only for `Enter`, `Escape`, `Tab`, `ArrowUp`, `ArrowDown`, `ArrowLeft` and `ArrowRight`;
  - `editor.open` and `file` paths must be relative and stay inside `run.dir/workspace` after `path.resolve` and `fs.realpath`.

  Otherwise throw `not allowed: <reason>` before touching the UI.
- [X] T035 [US2] Implement the stdio JSON-RPC part of `e2e/mcp/server.ts` (Node 24 type stripping, no SDK), following [contracts/mcp-tools.md](contracts/mcp-tools.md):
  - parse `--fixture` (required) and `--goal`;
  - read stdin line by line;
  - handle `initialize` (echo the client's `protocolVersion`, `capabilities: { tools: {} }`, `serverInfo`) and `notifications/initialized` (no reply);
  - `tools/list` returns the three tools with JSON Schemas for `action`, `observation`, `description` and `checks`;
  - `tools/call` dispatches;
  - every other request gets error `-32601`;
  - logs go to stderr only.
- [X] T036 [US2] Implement the recorder in `e2e/mcp/server.ts`, following contracts/mcp-tools.md:
  - **Script file and launch**: at start, print `e2e/runs/<yyyyMMdd-HHmmss>-<fixture>.yaml` to stderr. Launch on the first `tools/call`.
  - **`act`**: appends a step with the action and, when the action failed, its `error`. Returns `{ step, ok, error? }`.
  - **`observe`**: adds the observation to the current step (step 0 before the first act) with `check: false`. Returns `{ ref, value }`.
  - **`report_finding`**: validates that every ref exists, sets `check: true` on them, and appends `{ description, checks }`. Returns `{ finding, steps: "1-<max>" }`.
  - **Writing and errors**: after every call, `writeScript` the whole script (atomic). Invalid input → `isError: true`, nothing recorded. A crash records `error` on the current step, writes the script, and later calls return `run ended: <reason>`.
  - **Shutdown**: on stdin close, close the run.

**Checkpoint**: T032 and T033 pass. A manual exploratory run (T041) leaves a script that replays.

---

## Phase 6: Polish and cross-cutting concerns

- [ ] T037 [P] `e2e/tests/boundaries.spec.ts`. `// Spec 041 FR-016`: import `.vscode-test.mjs` and assert that none of its `files` globs matches a file under `e2e/`. Import `e2e/playwright.config.ts` and assert that its `testDir` matches no file under `src/test/`.
- [ ] T038 [P] Add an "End-to-end tests" part to the contributing section of `README.md`. Cover `E2E_PYTHON`, `npm run test:e2e`, replaying with `E2E_SCRIPTS`, and saving a run by moving it to `e2e/recorded/`. Link `specs/041-e2e-exploratory-tests/quickstart.md` for exploratory runs.
- [ ] T039 [P] Add a `CHANGELOG.md` "Unreleased" entry: end-to-end UI test suite with recorded, replayable AI exploration (spec 041).
- [ ] T040 Remove the temporary `041-e2e-exploratory-tests` branch trigger from `.github/workflows/ci.yml` (added in T011). Run `npm test` and confirm that the existing suites report the same tests and results as on `main` (FR-016, SC-005). Run `npm run compile` (lint and type-check incl. `e2e/`). Run `npm run test:e2e` locally on Windows. Confirm all four CI `e2e` jobs are green.
- [ ] T041 [manual] Quickstart §3: run an exploratory session with Claude Code limited to the `doorstop-e2e` MCP tools (goal "try to break the item lifecycle"). Interrupt one run with Ctrl+C, and replay the left script with `E2E_SCRIPTS`. Move one useful script to `e2e/recorded/` and confirm it passes in CI (FR-015, SC-003, SC-006).
- [ ] T042 Set `**Status**: Implemented` in `specs/041-e2e-exploratory-tests/spec.md` in the change that completes T040.

---

## Dependencies and execution order

- **Phase 1**: T001 → T002, T003 [P] → T004 → **T005 spike (gate)**.
- **Phase 2**: T006 → T007. T008 (test) can be written alongside them. T009 → T010 → T011. Blocks all stories.
- **US1 (Phase 3)**: tests T012 to T019 [P] first. Then T020 → T021 → T022 → T023 → T024 (one file, in order) and T025.
- **US3 (Phase 4)**: needs US1's `api.ts` (replay performs actions). Tests T026 to T028 [P] first. Then T029 → T030 → T031.
- **US2 (Phase 5)**: needs US1 (`api.ts`) and US3 (`script.ts`, `replay`). Tests T032 and T033 [P] first. Then T034 → T035 → T036.
- **Polish**: T037 to T039 [P] at any time after Phase 2. T040 to T042 last.

## Parallel examples

```text
# US1 tests, all different files:
T012 tree.spec.ts · T013 commands.spec.ts · T014 codelens.spec.ts · T015 hover.spec.ts
T016 editor.spec.ts · T017 documentView.spec.ts · T018 diagram.spec.ts · T019 notebook.spec.ts

# US3 tests:
T026 script.spec.ts · T027 replay.spec.ts · T028 recorded.spec.ts

# US2 tests:
T032 restrictions.spec.ts · T033 mcp.spec.ts
```

## Implementation strategy

1. **MVP**: Phases 1 to 3. The spike gate comes first; after it, scripted E2E tests cover every surface and run in CI on 4 jobs.
2. **+US3**: step scripts and replay. The hand-written `add-item.yaml` proves determinism (20/20).
3. **+US2**: the MCP server and recorder. These are thin, because the API and script format already exist and are tested.
4. Stop at any checkpoint. Each phase leaves CI green.

## Notes

- No retries anywhere. A flaky test is fixed or removed (Principle VI).
- Every test's trace comment lists every FR it checks (Principle VIII). The FR → test table is in [plan.md](plan.md).
- Commit after each task or checkpoint.
