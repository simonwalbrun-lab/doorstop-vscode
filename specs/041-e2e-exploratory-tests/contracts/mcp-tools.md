# Contract: MCP Server for Exploratory Runs

Start: `node e2e/mcp/server.ts --fixture <name> [--goal "<text>"]`.
Transport: MCP stdio (newline-delimited JSON-RPC 2.0). Handled methods:
`initialize`, `notifications/initialized`, `tools/list`, `tools/call`. Any other
request gets JSON-RPC error `-32601`.

VS Code launches from a fresh copy of the fixture on the first `tools/call`. It
closes when stdin closes. The step script is
`e2e/runs/<yyyyMMdd-HHmmss>-<fixture>.yaml`, rewritten after every tool call.
Its path is printed to stderr at start.

## Tools

The server offers exactly these three tools and no others (FR-009).

### `act`

- Input: `{ "action": <Action> }` ([actions.md](actions.md)).
- Effect: performs the action and appends a new step.
- Result: `{ "step": 4, "ok": true }` or `{ "step": 4, "ok": false, "error": "target not found: …" }`.
  A failed action is still recorded, with `error`.

### `observe`

- Input: `{ "observation": { "area": …, …params } }`.
- Effect: reads the area after it settles. The observation is added to the
  current step (step 0 before the first `act`) with `check: false`.
- Result: `{ "ref": "s4.o2", "value": "…" }`.

### `report_finding`

- Input: `{ "description": string, "checks": ["s4.o2", …] }`. At least one
  reference, each to an existing observation.
- Effect: sets `check: true` on the named observations and appends the finding
  to `findings`.
- Result: `{ "finding": 2, "steps": "1-4" }`.

## Errors

Invalid tool input (unknown action kind, a path outside the workspace copy, an
unknown reference) returns an MCP tool result with `isError: true` and a
message. No step is recorded for it. A crash of VS Code ends the run: the crash
is recorded as the current step's `error`, the script is written, and every
later call returns `isError: true` with "run ended: <reason>".
