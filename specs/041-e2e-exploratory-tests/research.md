# Research: End-to-End UI Tests with Recorded AI Exploration

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

The technical approach was given with the `/speckit-plan` input. This file
records the decisions, closes the gaps that input left open, and names what the
first task (the spike, R1) has to confirm.

## R1 — Driver: Playwright `_electron` against the VS Code binary

- **Decision**: `@playwright/test` 1.64.0 with `_electron.launch({ executablePath })`
  on the VS Code executable that `@vscode/test-electron`'s
  `downloadAndUnzipVSCode()` returns (cached in `.vscode-test/`). Pin 1.64.0, the
  version `media/pdf-export` already uses, so the repository has one Playwright
  version.
- **Rationale**: VS Code's own smoke tests drive the product through
  `playwright._electron.launch`, so the combination is known to work. Playwright
  brings `frameLocator` for webviews, `locator.ariaSnapshot()` for text
  observations, auto-waiting, traces and failure screenshots. No browser download
  is needed for Electron.
- **Alternatives**: WebdriverIO + `wdio-vscode-service` (fallback only if the
  spike fails); `vscode-extension-tester` (Selenium, slower, its page objects
  lag behind VS Code releases); extending `@vscode/test-electron` suites (they run
  inside the extension host and cannot click the UI or reach webview DOM).
- **Spike must confirm** (first task, Windows and Ubuntu with `xvfb-run`): launch
  works with Playwright's added `--inspect`/`--remote-debugging-port` arguments;
  whether Linux needs `--no-sandbox` or `--disable-gpu`; a tree ARIA snapshot of
  `doorstop.treeView` reads back the fixture items.
- **Spike result, Windows 11 (2026-12-01)**: confirmed on VS Code 1.148.0
  (stable) and 1.97.0. `_electron.launch` accepts the VS Code executable with
  Playwright's debug arguments. The extension activates, the real server is
  ready 9–12 s after launch, and the tree reads back through
  `getByRole('tree', { name: 'Explorer' })`. The sidebar has two trees,
  `Explorer` and `Commands`. Stable passed 3 runs out of 3, and one run takes
  about 18 s. Findings that change the design:
  - The ready toast's text appears twice in the DOM (the toast and an ARIA
    alert "Info: …"), so its locator must use `exact: true`.
  - The root document's row is labelled by its **folder name** (`workspace`,
    the copy's folder), not by its prefix `REQ`. Child documents are labelled
    `ARCH`, `EMPTY` and `MD`.
  - Tree rows' accessible names contain the **absolute path** of the document's
    `.doorstop.yml` in the temp folder, so a raw snapshot differs on every run.
    See R4: observations replace the run's workspace path with `<workspace>`.
  - After `app.close()`, a Python process keeps the run folder (its working
    directory) locked for up to about 3 s on Windows. `fs.rmSync` with
    `maxRetries` still failed with EPERM. A loop that retries `rmSync` every
    2 s works. Teardown uses that loop with a 30 s limit. No process outlived
    the run (Principle X holds).
  - Inherited `VSCODE_*` and `ELECTRON_RUN_AS_NODE` variables are removed from
    the launch environment, so a run started from a VS Code terminal does not
    attach to that instance.
  - Extra launch arguments: `--disable-telemetry`, `--disable-updates`,
    `--use-inmemory-secretstorage` (no OS keychain prompt).
- **Spike result, Ubuntu (2026-12-01)**: confirmed on `ubuntu-latest` under
  `xvfb-run -a`, with VS Code 1.97.0 and stable. The run was
  [46742642162](https://github.com/simonwalbrun-lab/doorstop-vscode/actions/runs/46742642162)
  with the temporary workflow `e2e-spike.yml`. **No extra Linux flags are
  needed** (`E2E_LINUX_ARGS` was empty): no `--no-sandbox`, no
  `--disable-gpu`. The interpreter from `actions/setup-python`
  (`steps.<id>.outputs.python-path`) plus `pip install -e ./server` is enough
  for `E2E_PYTHON`. **Decision: `_electron` stays; no WebdriverIO fallback.**

## R2 — Python and the real server in a fresh VS Code profile

- **Finding**: the extension starts the server only with the interpreter the
  `ms-python.python` extension reports (`getActiveEnvironmentPath`, spec 029
  FR-011/FR-012, no fallback). A fresh `--extensions-dir` has no Python
  extension, so the server would never start.
- **Decision**: Playwright `globalSetup` installs `ms-python.python` once per
  VS Code version into `e2e/.cache/extensions-<version>/` with the VS Code CLI
  (`--install-extension <id>@<version> --extensions-dir …`). Each run copies that
  folder into its temp directory, so the run's extensions dir is fresh (FR-003).
  User settings set `python.defaultInterpreterPath` to `E2E_PYTHON` (required
  environment variable: the prepared interpreter with `doorstop-vscode-server`
  installed). Extension versions are pinned per VS Code version in
  `e2e/harness/config.ts`, chosen in the spike, because the newest
  `ms-python.python` may not install on VS Code 1.97.
- **Spike must confirm**: a fresh profile with only `python.defaultInterpreterPath`
  set makes `getActiveEnvironmentPath` return that interpreter (also when the
  Python extension delegates to `ms-python.vscode-python-envs`); how long the
  per-run copy takes. If it is too slow, use the cache folder read-only and
  document why that still meets FR-003.
- **Alternatives**: a test-only interpreter setting in the extension (rejected:
  changes shipped behaviour for tests and contradicts spec 029); a shared
  extensions dir (fallback above).
- **Spike result, Windows (2026-12-01)**:
  - `python.defaultInterpreterPath` in a fresh profile is enough, on both
    VS Code versions.
  - **Pin `ms-python.python@2026.10.0` for 1.97.0 and stable.** That version
    installs on both.
  - On stable, the install also pulls in `ms-python.vscode-python-envs` 1.44.0.
    It is needed and is kept.
  - Pylance and debugpy are only `extensionPack` members, not
    `extensionDependencies`. The cache step uninstalls them.
    `--uninstall-extension` only lists the folders in `.obsolete`, so the step
    also deletes those folders and the `.obsolete` file.
  - Effect: the per-run copy of the extensions folder drops from about 8 s
    (180 MB) to about 2 s, so a per-run copy stays (no read-only fallback
    needed).
  - On 1.97.0, the debugpy folder stayed after the uninstall, though it is no
    longer in `extensions.json`. `globalSetup` (T007) must delete every folder
    that `extensions.json` does not list.

## R3 — Stable start state

- **Decision**: per run, a temp folder holding `workspace/` (copy of
  `testdata/<fixture>`), `user-data/` and `extensions/`. `user-data/User/settings.json`
  is written before launch:

  | Setting | Value | Why |
  |---|---|---|
  | `workbench.startupEditor` | `none` | no Welcome tab |
  | `update.mode` | `none` | no update toast |
  | `extensions.autoUpdate`, `extensions.autoCheckUpdates` | `false` | no network, no toasts |
  | `telemetry.telemetryLevel` | `off` | no network |
  | `window.menuStyle` | `custom` | context menus in the DOM |
  | `window.titleBarStyle` | `custom` | 1.97 has no `window.menuStyle`, and on Linux its native title bar makes context menus native, outside the DOM (found in Phase 3 CI, ubuntu + 1.97.0) |
  | `window.dialogStyle` | `custom` | modal confirmations in the DOM |
  | `files.simpleDialog.enable` | `true` | open/save dialogs as quick input, not native OS dialogs |
  | `workbench.reduceMotion` | `on` | no animations between snapshots |
  | `http.proxy` / `http.noProxy` | `http://127.0.0.1:9` / `["127.0.0.1", "localhost"]` | outbound HTTP fails, the local server stays reachable (FR-017) |
  | `python.defaultInterpreterPath` | `E2E_PYTHON` | R2 |
  | `workbench.tips.enabled`, `chat.disableAIFeatures` (where the version knows it) | `false` / `true` | fewer surprise panels and toasts |

  Launch arguments: `--extensionDevelopmentPath=<repo>` (uses `dist/`, built by
  `npm run compile` before the run), `--user-data-dir`, `--extensions-dir`,
  `--locale en`, `--disable-workspace-trust` (the temp copy is otherwise
  untrusted and the extension refuses to spawn the server, Principle IX; test
  profile only), `--skip-welcome`,
  `--skip-release-notes`, the workspace folder. Window size 1280×800, set through
  `electronApp.evaluate(({ BrowserWindow }) => …setSize(…))`.
- **Ready**: the launch waits until the toast "Doorstop server is ready." appears
  (text from `src/serverStartup.ts`) and the `doorstop.treeView` tree has at least
  one row, then runs `Notifications: Clear All Notifications`, so every run
  starts with no toasts. Timeout 120 s (cold Python extension activation on CI).
- **Teardown**: close the app (the server exits on stdin EOF), then delete the
  temp folder. On a failed test the folder is kept and its path is printed.
- **Alternatives**: `--extensionDevelopmentPath` vs installing the built VSIX:
  the dev path is chosen because it needs no packaging step and tests what `npm
  run compile` built. Not implemented: VSIX installation (not needed so far).

## R4 — Observations: what is read, and "settled"

- **Decision**: one locator per area, read as text (no pixels):

  | Area | Source |
  |---|---|
  | `tree` | one line per row: indentation by level, name without ", has actions", `[expanded]`, `[selected]`. Not the raw ARIA snapshot: it holds the inline toolbar of the row under the mouse, and 1.97 and stable differ in toolbar names and that suffix (found in Phase 3) |
  | `editor` | text of the visible lines of the active editor (`.view-lines`), with non-breaking spaces normalized |
  | `codelens` | one line per visible `.codelens-decoration` (`textContent`, "A | B | C"), top to bottom; `innerText` breaks between links and is empty for rows scrolled out of view |
  | `hover` | ARIA snapshot of the visible `.monaco-hover` |
  | `notifications` | ARIA snapshot of the toast container |
  | `quickInput` | ARIA snapshot of the open quick pick or input box |
  | `menu` | ARIA snapshot of the open context menu |
  | `webview` | ARIA snapshot of the body of the active webview (`iframe.webview.ready` → `#active-frame`), selected by its editor tab title |
  | `notebookOutput` | ARIA snapshots of all outputs of the visible notebook, in screen order (the output webview keys them by cell id, not index) |
  | `file` | content of a file, or the sorted names in a folder, inside the run's workspace copy |

  Line endings are normalized to `\n` before storing or comparing. Every
  occurrence of the run's workspace path is replaced with `<workspace>`. This
  covers drive-letter case, `\` and `/` separators, and the `\\` escaping that
  ARIA snapshots use. Without it, tree rows contain the temp path and no tree
  check could ever replay (spike result, R1).
- **Checks retry** (found in Phase 3): an effect can start after an area looked settled (Add Item's
  server round trip takes ~1 s), so `expectObservation` re-observes until the value matches or 10 s
  pass, like Playwright's own assertions. Other Phase 3 findings: VS Code ignores a click right after
  a context menu opens (entries are picked by hover + Enter); the quick input field must be filled,
  not typed into (keys before it has focus get lost); hidden menus stay in the DOM (only the visible
  `menu` role counts); test profile turns off problem badges, issue-comment toasts, Copilot chat,
  the secondary side bar and word wrap.
- **Settled**: an area is read every 200 ms; it counts as settled when two
  consecutive reads are equal and no progress indicator is visible (any
  `.monaco-progress-container.active`, including progress toasts). Timeout 10 s;
  after that the step fails with "<area> did not settle within 10 s".
- **Rationale**: text and ARIA are the same on every machine and theme; the
  10 s cap keeps a hanging step from eating the test timeout. Progress toasts
  appear only after 1 s (Principle VII), so a check on a notification can be
  timing-dependent; such observations are best kept as information (FR-013).

## R5 — Actions and their limits

- **Decision**: actions are plain data objects (full list in
  [contracts/actions.md](contracts/actions.md)). Beyond the user's list, three are
  needed for FR-004's "answer the prompts, pickers and confirmations":
  `dialog.pick` (custom modal dialogs), `key.press` (only `Enter`, `Escape`,
  `Tab`, arrow keys) and `editor.open` (open a workspace file through Quick Open).
  `tree.contextMenu` without `entry` only opens the menu, so the agent can observe
  `menu` before choosing.
- **Restriction**: `command.run` accepts only commands contributed in this
  repository's `package.json` (read at runtime). Paths given to `editor.open` and
  `file` must resolve inside the workspace copy. Fixture names must match
  `^[a-z0-9-]+$` and name a folder under `testdata/`.
- **Rationale**: these limits are what make FR-009's "no others" hold. An
  unrestricted `command.run` or `key.press` would let the agent open the
  integrated terminal and get a shell, and an unchecked `file` path would let it
  read any file on the machine. Scripted tests use the same API and therefore the
  same limits.
- **Target lookup**: 5 s, then the action fails with "target not found: …".
- **Quick input differs between versions** (found in Phase 2 CI): the text field
  is a `combobox` in 1.97 and a `textbox` in stable, and 1.97 also has checkbox
  `input`s in the widget. Actions that type into the Command Palette or a quick
  pick (`command.run`, `input.type`) wait for `.quick-input-widget` and type into
  the focused field instead of locating it.

## R6 — Step script format and replay

- **Decision**: YAML, one file per run, schema in
  [contracts/step-script.md](contracts/step-script.md). Parsed and written with
  the `yaml` package (dev dependency), which round-trips multi-line block
  scalars, so ARIA snapshots stay readable in review.
- **Replay**: launch from the named fixture, then per step: perform the action
  (an action that fails, or succeeds where the recording failed, fails the
  replay); read every observation of the step; compare those with `check: true`
  for exact string equality. The first difference fails with step number,
  recorded value and actual value. The actual run is written as a step script and
  attached to the test result, so information-only values are "recorded again"
  (FR-014).
- **Invalid script**: replay refuses to start and names the YAML line (the
  parser's position) of the first error.
- **Saved tests**: a recorded run is saved by moving its file from `e2e/runs/`
  (git-ignored) to `e2e/recorded/`. `e2e/tests/recorded.spec.ts` turns every file
  there into one Playwright test. `E2E_SCRIPTS=<glob>` replays other files with
  the same spec.
- **Alternatives**: JSON (no YAML dependency, but multi-line snapshots become
  unreadable escaped strings); Playwright codegen output (no observations, not a
  data format the agent can write).

## R7 — Exploratory runs: MCP server without the SDK

- **Decision**: `e2e/mcp/server.ts`, run with Node 24's built-in type stripping,
  speaks MCP's stdio transport (newline-delimited JSON-RPC 2.0) and handles
  `initialize`, `notifications/initialized`, `tools/list` and `tools/call` for
  three tools: `act`, `observe`, `report_finding` (see
  [contracts/mcp-tools.md](contracts/mcp-tools.md)). VS Code is launched on the
  first tool call, so MCP start-up stays fast. A recorder writes the whole step
  script to `e2e/runs/<timestamp>-<fixture>.yaml` after every tool call (write to
  a temp file, then rename), so an aborted run leaves a valid script.
- **Rationale**: three request types are about 80 lines; `@modelcontextprotocol/sdk`
  would add a runtime dependency tree (schema library, HTTP transports) for a
  dev-only tool (Principle IV). If MCP protocol changes make the hand-written
  handler a maintenance burden, switch to the SDK with a Principle IV note.
- **Agent restriction**: the harness can offer only its three tools; whether the
  agent also has shell or file tools is set where the agent is started. The
  quickstart shows a Claude Code invocation with this MCP server as the only
  allowed tool source. The design stays agent-agnostic.

## R8 — Determinism rules for the suite

- **Decision**: `workers: 1`, `retries: 0`, `fullyParallel: false`; each test
  launches its own VS Code (no shared app between tests); screenshots and traces
  only on failure (`screenshot: 'only-on-failure'`, `trace: 'retain-on-failure'`).
  Test timeout 5 min (launch included).
- **Rationale**: Principle VI forbids retries. One worker avoids CPU contention
  on 2-core CI runners, which is the main source of timing differences. The
  server already binds to a free port (`--port 0`), so parallel runs would work
  later if needed.

## R9 — CI

- **Decision**: new job `e2e` in `.github/workflows/ci.yml`, matrix
  `os: [ubuntu-latest, windows-latest]` × `vscode: ['1.97.0', stable]`,
  `fail-fast: false`. Steps: checkout with submodules, Node 24, Python 3.12,
  `pip install -e ./server`, `npm ci`, `npm run compile`, then `npm run test:e2e`
  (Linux: under `xvfb-run -a`), with `E2E_VSCODE_VERSION` and
  `E2E_PYTHON` (`steps.setup-python.outputs.python-path`). Upload
  `playwright-report/` on failure.
- **Rationale**: Principle V requires both OSes and both VS Code versions. The
  existing `extension-integration-tests` job and `.vscode-test.mjs` stay unchanged
  (FR-016).
- **Risk**: ARIA snapshots of VS Code's own UI can differ between 1.97 and
  stable. Checks therefore target extension-owned content (tree rows, webview
  bodies, files) where possible. If a check must differ by version, the test
  records that, not a retry.
