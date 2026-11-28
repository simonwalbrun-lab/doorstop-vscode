# Contract: `POST /matrix` and `POST /matrix/check`

## `POST /matrix/check` – validation while typing

Sent debounced (500 ms) while the user types. It is background work the user
did not trigger, so it MUST NOT hold the request lock (constitution I):
`/matrix/check` is listed in `_UNLOCKED_PATHS` in
`server/src/doorstop_server/lock.py`. It only parses the request text with
`compile_matrix` — no git, no tree, no shared server state — so running it
beside a locked request is safe.

Request:

```json
{
  "query": "<cell text>",
  "presets": { "release": { "columns": { "tags": "release/*" } } }
}
```

Response 200:

```json
{ "errors": [ { "message": "Unknown key `tag:` in columns. Use tags, merges, commits, hashes or last.", "line": 4 } ] }
```

`errors` is empty when the cell is valid. `line` is 1-based within the cell,
`null` when unknown.

## `POST /matrix` – run

One request per cell run. Holds the request lock like every request. The
request has the same `query` and `presets` fields as `/matrix/check`; the cell
is fully checked first (same errors as `/matrix/check`).

## Response 200 – run

```json
{
  "header": {
    "at": "4b1d…", "axes": ["tags release/*"], "rowCount": 4, "columnCount": 4,
    "evaluatedAt": "2026-11-09T14:03:11+01:00"
  },
  "columns": [ { "sha": "a1b2…", "label": "v0.1", "date": "2025-10-01T10:00:00+02:00" } ],
  "rows": [
    {
      "uid": "ST-001", "path": "C:/repo/reqs/st/ST-001.yml", "text": "Login with valid user",
      "cells": [ { "state": "invalid", "value": "pass", "causes": ["suspect link to REQ-004"] } ]
    }
  ],
  "editable": false,
  "errors": []
}
```

When the cell has errors, the run returns `errors` (same shape as validation)
and no `header`/`rows`. Empty results are not errors: `rows: []` or
`columns: []` with the header; the extension shows "No item matched the
filter" / "No repository state matched columns (axes: …)".

## Typed errors (non-200, `{"error": {code, message}}`, spec-wide shape)

| Code | Status | Message names |
| --- | --- | --- |
| `NOT_A_GIT_REPOSITORY` | 409 | the project folder; "open a folder inside a git repository" |
| `GIT_NOT_FOUND` | 409 | "install git and make it available on PATH" |
| `UNKNOWN_REF` | 400 | the ref; "use HEAD, a tag (git tag) or a commit hash" |
| `SHALLOW_HISTORY` | 409 | the missing commit; "fetch full history (git fetch --unshallow)" |
| `STATE_UNREADABLE` | 409 | commit + Doorstop's message for a tree that cannot be built |
| `GIT_FAILED` | 409 / 504 | the git command and its first error line, or the timeout; "check with git status" / "limit with last:" |
| `cancelled` | 499 | client disconnected (notebook interrupt) |

No response ever contains a traceback (constitution III).

## `POST /batch` change (spec 036)

`query` may be a matrix cell: `_edit_of` takes its `edit:`. New operation
`reset` (bare entry): result `changed` with the reset fields, or `skipped`
with "document has no attribute defaults".
