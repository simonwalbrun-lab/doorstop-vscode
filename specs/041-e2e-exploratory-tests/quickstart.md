# Quickstart: End-to-End UI Tests with Recorded AI Exploration

Spec: [spec.md](spec.md) · Formats: [contracts/](contracts/)

## Prerequisites

- Node 24 and `npm ci` done.
- A Python interpreter with the server installed (`pip install -e ./server`).
  Set `E2E_PYTHON` to its path, e.g. `server/.venv/Scripts/python.exe`
  (Windows) or `server/.venv/bin/python` (Linux).
- Network access for the first run only. Global setup downloads VS Code into
  `.vscode-test/` and the pinned Python extension into `e2e/.cache/`. The tests
  themselves need no network.
- Linux without a display: prefix the commands with `xvfb-run -a`.
- Optional: `E2E_VSCODE_VERSION` (default `stable`; CI also uses `1.97.0`).

## 1. Scripted tests (US1)

```sh
npm run test:e2e
```

Expected: one test per surface (tree, commands, context menu, CodeLens, hover,
editor, Document View, diagram, notebook) plus the launch, replay, MCP and
boundary tests pass. `npm run test:e2e` builds the extension first
(`pretest:e2e` → `npm run compile`).

Check FR-003 by hand: `git status testdata/` is clean afterwards.

## 2. Replay (US3)

```sh
npm run test:e2e -- recorded                          # all of e2e/recorded/*.yaml
E2E_SCRIPTS="e2e/runs/*.yaml" npm run test:e2e -- recorded   # other scripts
```

Expected: each script is its own test. To see a failure, change one
`check: true` value in a copy of a script and replay the copy. The test fails
and names the step plus the recorded and actual values. Changing a
`check: false` value does not fail the test.

SC-002 (no flakes): `npm run test:e2e -- recorded --repeat-each=20` must pass
20 out of 20 times for each script.

## 3. Exploratory run (US2) [manual]

The MCP server is agent-agnostic. Example with Claude Code, with the harness as
its only tool source (check the flags with `claude --help` for your version):

Build the extension first (`npm run compile`): the server loads it from `dist/`.
On its first tool call the server downloads VS Code and builds the extensions
cache if needed (same as `npm run test:e2e`). `node` must be 24+ (it runs the
TypeScript directly), and the agent must start it in the repository root.

`e2e/mcp.json` (not committed; it holds a local path):

```json
{ "mcpServers": { "doorstop-e2e": {
  "command": "node",
  "args": ["e2e/mcp/server.ts", "--fixture", "regression", "--goal", "try to break the item lifecycle"],
  "env": { "E2E_PYTHON": "<path to the interpreter with doorstop-vscode-server>" }
} } }
```

```sh
claude -p "Try to break the item lifecycle. Use only the doorstop-e2e tools. Report each finding with report_finding." \
  --mcp-config e2e/mcp.json --strict-mcp-config \
  --tools "" --allowedTools "mcp__doorstop-e2e"
```

Expected: stderr names `e2e/runs/<time>-regression.yaml`. The file grows with
every tool call and still exists if the run is interrupted (Ctrl+C). Each
finding lists the `checks` it rests on, and those observations have
`check: true`.

## 4. Keep a run as a regression test (FR-015)

```sh
git mv e2e/runs/<time>-regression.yaml e2e/recorded/<name>.yaml   # or plain mv, since runs/ is ignored
npm run test:e2e -- recorded
```

Expected: the new file runs as its own test and passes against the unchanged
extension.

## 5. Boundaries (FR-016, FR-017)

```sh
npm test   # the existing @vscode/test-cli suites: same tests, same results as before
```

In CI, the `e2e` job runs on ubuntu and windows with VS Code 1.97.0 and stable.
It runs no AI agent and makes no outbound network calls.
