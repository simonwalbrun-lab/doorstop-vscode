# Data Model: End-to-End UI Tests with Recorded AI Exploration

Spec: [spec.md](spec.md) · Formats: [contracts/](contracts/)

All data lives in files or in memory for one run. There is no database.

## Fixture

| Field | Meaning | Rules |
|---|---|---|
| `name` | Folder name under `testdata/` | `^[a-z0-9-]+$`; the folder must exist and contain `.doorstop.yml` (directly or below) |

Never written to. Every run copies it (FR-003).

## Run

One launched VS Code instance working on one fixture copy.

| Field | Meaning |
|---|---|
| `dir` | Temp folder: `workspace/`, `user-data/`, `extensions/` |
| `fixture` | The fixture's name |
| `app`, `window` | Playwright Electron app and its first window |
| `commands` | IDs contributed in `package.json`, the allowlist for `command.run` |

**States**: `launching` → `ready` (server ready toast seen, tree has rows,
notifications cleared) → `closed`. A launch that does not reach `ready` within
120 s fails. `closed` deletes `dir` unless the test failed.

## Action

A plain object `{ kind, ...params }`. Kinds and parameters:
[contracts/actions.md](contracts/actions.md). Each action either succeeds or
fails with an error message (`target not found: …`, `not allowed: …`,
`did not settle …`, or the crash text).

## Observation

| Field | Meaning | Rules |
|---|---|---|
| `area` | One of `tree`, `editor`, `codelens`, `hover`, `notifications`, `quickInput`, `menu`, `webview`, `notebookOutput`, `file` | |
| `title` | Tab title of the webview | `webview` only |
| — | (`notebookOutput` has no parameter: all outputs of the visible notebook, in screen order) | |
| `path` | Path relative to the workspace copy, `/` separators | `file` only; must stay inside the copy |
| `value` | Text read after the area settled, `\n` line endings | |
| `check` | `true`: compared on replay; `false`: information | Recorder writes `false`; the agent's `report_finding` or the developer sets `true` (FR-013) |

## Step

| Field | Meaning |
|---|---|
| `action` | The action performed; absent for observations made before the first action |
| `error` | Present when the action failed during recording; always compared on replay |
| `observations` | Observations read after the action, in order |

## Step script

| Field | Meaning |
|---|---|
| `version` | `1` |
| `fixture` | Fixture name |
| `goal` | The agent's goal (exploratory runs only) |
| `recorded` | ISO time and VS Code version of the recording (information) |
| `steps` | Ordered steps |
| `findings` | Findings reported by the agent |

**Lifecycle**: written to `e2e/runs/` during an exploratory run (rewritten
after every tool call) → optionally edited by hand (check marks) → saved by
moving it to `e2e/recorded/`, where it runs as a regression test (FR-015).

## Finding

| Field | Meaning |
|---|---|
| `description` | What the agent judged wrong |
| `checks` | References `s<step>.o<observation>` (1-based) of the observations it rests on; all set to `check: true` |

The steps that reproduce a finding are steps 1 through the highest step its
`checks` name.

## Replay result

| Field | Meaning |
|---|---|
| `passed` | All actions behaved as recorded and all checks were equal |
| `failure` | First failure: step number, observation reference, recorded value, actual value; or the action error |
| `actual` | The replay's own step script, attached to the test result |
