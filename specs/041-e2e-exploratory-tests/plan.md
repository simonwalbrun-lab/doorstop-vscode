# Implementation Plan: End-to-End UI Tests with Recorded AI Exploration

**Branch**: `041-e2e-exploratory-tests` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/041-e2e-exploratory-tests/spec.md`

## Summary

A new, separate test suite under `e2e/` drives a real VS Code through
Playwright's Electron support. It uses the VS Code build that
`@vscode/test-electron` already downloads, loads the extension from the
repository, and works on a fresh temp copy of a `testdata/` fixture, with a
fresh profile and a fresh extensions folder. The extension starts the real
Doorstop server itself, through the pinned Python extension and the
interpreter in `E2E_PYTHON`. One small API module offers actions as plain data
objects and observations as text (ARIA snapshots, visible editor lines, file
contents), each read only after its area has settled. Scripted tests, replay
and the MCP server for AI exploration all use this same API with the same
restrictions. The MCP server records every exploratory run as a YAML step
script. Replay runs a script without the AI and compares only observations
marked `check: true`. Scripts moved to `e2e/recorded/` run as regression tests.
The existing `@vscode/test-cli` suites are not touched. CI gets an `e2e` job on
ubuntu and windows × VS Code 1.97.0 and stable.

## Technical Context

**Language/Version**: TypeScript (Node 24, run directly by Playwright and by
Node's type stripping; no build step for `e2e/`). The extension and server are
unchanged.

**Primary Dependencies**:

- New dev dependencies (Principle IV, see Constitution Check):
  `@playwright/test` 1.64.0 (the version `media/pdf-export` already pins) and
  `yaml`.
- Reused: `@vscode/test-electron` (VS Code download and CLI path).
- Test-time only: the `ms-python.python` extension, pinned per VS Code version
  (research R2).
- No MCP SDK: the stdio JSON-RPC handler is written by hand (research R7).

**Storage**: files only. Fixture copies, profiles and extensions live in an OS
temp folder per run. Step scripts are in `e2e/runs/` (git-ignored) and
`e2e/recorded/` (committed).

**Testing**: Playwright Test, config `e2e/playwright.config.ts`, `workers: 1`,
`retries: 0`. Pure script logic (parse, validate, compare) is tested in
`e2e/tests/script.spec.ts` without launching VS Code.

**Target Platform**: Windows and Linux (CI: `windows-latest`, `ubuntu-latest`
with `xvfb-run`). VS Code 1.97.0 (`engines.vscode` minimum) and stable.

**Project Type**: test harness for a VS Code extension.

**Performance Goals**: the launch reaches `ready` within 120 s on a cold CI
runner. Each action finds its target within 5 s, and each observation settles
within 10 s (poll every 200 ms, two equal reads, no visible progress
indicator). Each test has a 5 min timeout.

**Constraints**:

- No retries and no pixel comparison.
- Tests make no outbound network calls (`http.proxy` points to a dead port).
- The committed fixture is never written to.
- The agent can use only `act`, `observe` and `report_finding`.
- `command.run` is limited to this extension's commands, and file paths must
  stay inside the workspace copy.

**Scale/Scope**:

- Fixture: `testdata/regression` (10 REQ items plus a child document and a
  diagram).
- About 14 spec files and 1 to 3 recorded scripts at first.
- Nine UI surfaces (FR-004).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: no change.*

| # | Principle | Status | Notes |
|---|---|---|---|
| I | Server is the single source of truth | PASS | No extension or server change. The suite runs against the real server, never a stub (FR-002). |
| II | No reinvention of Doorstop functionality | N/A | No Doorstop logic. Item files are read only as text for observations. |
| III | Error handling | PASS | Every failure names its step and the expected and actual value (FR-007, FR-014). Invalid scripts are refused with file:line. MCP input errors return `isError` results. A crash is recorded, not lost (contracts). |
| IV | No dependencies without justification | PASS (justified) | **@playwright/test**: the existing `@vscode/test-electron` suites run inside the extension host and can call the API, but cannot click the workbench UI or reach webview DOM. Playwright's Electron driver can, and its version is already pinned in the repo. Writing a CDP-based driver ourselves would be far larger. **yaml**: the user chose YAML step scripts, Node has no YAML parser, and writing one that round-trips block scalars is worse. **MCP SDK not added**: three JSON-RPC methods are about 80 lines (R7). All three are dev-only and do not ship in the VSIX. |
| V | Typed, linted, tested | PASS | `lint` becomes `eslint src e2e`, and `check-types` adds `tsc -p e2e --noEmit`. The root `tsconfig.json` gets `"include": ["src"]` so `rootDir: src` does not break on `e2e/`. The CI job covers both OSes and VS Code 1.97.0 plus stable. No new shipped dependency, so `npm audit` gating is unchanged. |
| VI | CI-runnable test per feature (determinism) | PASS | New `e2e` CI job. Headless on Linux via xvfb. Every run creates its own temp state and deletes it. No network, no AI, no fixed port (the server uses `--port 0`). Determinism comes from fixed settings, locale and window size, the settle rule, `workers: 1` and `retries: 0`. A flaky test must be fixed or removed, never retried. |
| VII | Long-running operations visible | N/A | No user-facing operation is added. The harness waits for progress indicators to disappear before observing. |
| VIII | Traceable test per FR | PASS | Every spec file starts each test with `// Spec 041 FR-NNN, …`. Mapping below. All 17 FRs are covered. Note: `ci.yml` has no FR-coverage step yet. This is an existing gap and this feature does not add the step. |
| IX | Untrusted content and callers | PASS (justified) | Agent input is untrusted. Fixture names, file paths and commands are validated (R5). Workspace trust is disabled **only in the throwaway test profile** (`--disable-workspace-trust`), so the extension may spawn the server from the temp copy. Shipped behaviour is unchanged. |
| X | Activation never blocks; nothing outlives | PASS | The harness closes VS Code after every test and on MCP stdin EOF. The server exits on stdin EOF. Temp folders are removed, except after a failed test, where they are kept for inspection. |
| XI | Fast on large projects | N/A | No new user action or request. |
| XII | Native, accessible UX | N/A | No UI. Observations rely on ARIA names, so missing labels become visible in tests. |

**Complexity Tracking**: none beyond the IV and IX justifications above.

## FR → test mapping (Principle VIII)

| Test file (`e2e/tests/`) | FRs |
|---|---|
| `launch.spec.ts`: launch from fixture, server ready, tree from the real server; check → mutate → fresh run sees the original (SC-004); outbound HTTP blocked | FR-001, FR-002, FR-003, FR-017 |
| `tree.spec.ts`: expand, select, context menu "Add Item", tree shows it, file on disk; a wrong expectation fails naming step, expected, actual | FR-004, FR-005, FR-006, FR-007, FR-008 |
| `commands.spec.ts`: Command Palette with quick pick, input box and modal confirmation | FR-004, FR-005, FR-008 |
| `codelens.spec.ts`, `hover.spec.ts`, `editor.spec.ts`, `documentView.spec.ts`, `diagram.spec.ts`, `notebook.spec.ts` | FR-004, FR-005, FR-008 |
| `script.spec.ts` (no VS Code): parse and validate, `check` default, compare and failure message, invalid line reported | FR-011, FR-013, FR-014 |
| `restrictions.spec.ts`: foreign command, path outside the copy, disallowed key, bad fixture name rejected | FR-009 |
| `replay.spec.ts`: sample script passes; a changed check fails naming the step; a changed info value passes; a missing target fails | FR-012, FR-014 |
| `recorded.spec.ts`: one test per `e2e/recorded/*.yaml` (or `E2E_SCRIPTS`) | FR-015 |
| `mcp.spec.ts`: spawn the MCP server; `tools/list` is exactly the 3 tools; act, observe, report_finding set checks and the finding; kill mid-run leaves a valid script that replays | FR-009, FR-010, FR-011, FR-012, FR-013 |
| `boundaries.spec.ts`: `.vscode-test.mjs` globs match no `e2e/` file, and the Playwright `testDir` matches no `src/test` file | FR-016 |

## Project Structure

### Documentation (this feature)

```text
specs/041-e2e-exploratory-tests/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── actions.md
│   ├── step-script.md
│   └── mcp-tools.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
e2e/
├── playwright.config.ts   # testDir tests/, workers 1, retries 0, globalSetup, failure screenshots/traces
├── tsconfig.json          # noEmit, allowImportingTsExtensions, erasableSyntaxOnly
├── harness/
│   ├── config.ts          # timeouts, pinned extension versions, settings, env (E2E_PYTHON, E2E_VSCODE_VERSION)
│   ├── globalSetup.ts     # download VS Code, install pinned ms-python.python into .cache/
│   ├── launch.ts          # temp copy, profile, _electron.launch, ready, close/cleanup
│   ├── api.ts             # perform(action), observe(observation), restrictions, settle
│   ├── script.ts          # step script types, YAML read/validate/write, replay, compare
│   └── fixture.ts         # Playwright test.extend({ run }), expectObservation
├── mcp/
│   └── server.ts          # stdio JSON-RPC, tools act/observe/report_finding, recorder
├── tests/                 # *.spec.ts (mapping above)
├── recorded/              # committed step scripts = regression tests
├── runs/                  # exploratory output (git-ignored)
└── .cache/                # extensions per VS Code version (git-ignored)
```

Other changes:

- **`package.json`**:
  - New dev dependencies: `@playwright/test@1.64.0` and `yaml`.
  - New scripts: `test:e2e` (`playwright test -c e2e`) and `pretest:e2e` (`npm run compile`).
  - Changed scripts: `lint` (adds `e2e`) and `check-types` (adds `tsc -p e2e --noEmit`).
- **`tsconfig.json`**: `"include": ["src"]`.
- **`.gitignore`**: `e2e/runs/`, `e2e/.cache/`, `playwright-report/`, `test-results/`.
- **`.github/workflows/ci.yml`**: new `e2e` job (research R9).
- **`README.md`** (contributing section) and **`CHANGELOG.md`** (Unreleased), as required by the workflow rules.

`.vscode-test.mjs`, `src/test/` and the existing CI jobs are unchanged (FR-016).

**Structure Decision**: one top-level `e2e/` folder, separate from `src/` so
that `tsc -p .`, `out/` and `@vscode/test-cli` never pick it up. Scripted
tests, replay and the MCP server share `harness/api.ts`. That shared module is
what makes FR-009 ("the same actions and observations") hold by construction.

## Build order

1. **Spike** (research R1/R2): `_electron.launch` of the downloaded VS Code on
   Windows and in Ubuntu CI under xvfb. Read the `doorstop.treeView` ARIA
   snapshot with the server started through the pinned Python extension. If
   `_electron` cannot drive VS Code, switch to WebdriverIO +
   `wdio-vscode-service` and re-plan before going on.
2. Launch and fixture, then `launch.spec.ts` and the CI job.
3. `api.ts` and the surface tests (US1).
4. `script.ts`, replay, `recorded/` (US3).
5. MCP server and recorder (US2), as a thin wrapper over `api.ts` and `script.ts`.
