# Data Model: Test Report Matrix

## Matrix cell (input)

A notebook cell with language `doorstop-matrix`; YAML mapping. Syntax in
[contracts/matrix-cell.md](contracts/matrix-cell.md).

| Section | Type | Required | Meaning |
| --- | --- | --- | --- |
| `preset` | name | no | Start from this preset (R12) |
| `scope.at` | ref | no (default `HEAD`) | State the rows are taken from (R3) |
| `filter` | filter (spec 022 grammar + `in`) | no (all items) | Rows |
| `columns` | mapping | yes (after preset) | Column axes (R4) |
| `validity` | filter | no (all present cells valid) | When a cell is valid (R6) |
| `show` | field name | yes | Field shown in each cell |
| `edit` | edit list (spec 036 + `reset`) | no | Batch edit of ticked rows (R9) |

Validation: unknown keys, wrong types, unparsable conditions, unknown preset,
missing `columns`/`show` → errors with a line number; nothing is evaluated.

## Preset

Setting `doorstop.matrix.presets`: `{ "<name>": { <sections> } }`. Merge:
preset sections, then each cell section replaces the preset's section of the
same name.

## Column state

| Field | Type | Notes |
| --- | --- | --- |
| `sha` | 40-hex | Full commit SHA |
| `label` | text | tag name, else 7-char SHA |
| `date` | ISO 8601 | Commit date, for the label tooltip |

Ordered oldest → newest; at most `last` entries.

## Row

| Field | Type | Notes |
| --- | --- | --- |
| `uid` | text | Item UID at `scope.at` |
| `path` | absolute path | Same item in the working copy (click target) |
| `text` | text | First line of item text, ≤ 60 chars, `…` when cut |
| `cells` | Cell[] | One per column, same order |

## Cell

| Field | Type | Notes |
| --- | --- | --- |
| `state` | `absent` \| `empty` \| `valid` \| `invalid` | R6 |
| `value` | text | `show` value (lists joined with `, `), "" for absent/empty |
| `causes` | text[] | Only for `invalid`; tooltip lines |

State per cell (no transitions; each cell is computed independently):

```text
item not in column tree ─────────────► absent   (empty, no colour)
show value missing/empty ────────────► empty    ("", no colour)
validity satisfied (or no validity) ─► valid    (green)
otherwise ───────────────────────────► invalid  (yellow, causes in tooltip)
```

## Matrix result (output, stored in cell metadata `matrixOutput`)

| Field | Type |
| --- | --- |
| `header.at` | 40-hex SHA of `scope.at` |
| `header.axes` | text[] e.g. `["tags release/*", "merges"]` |
| `header.rowCount`, `header.columnCount` | int |
| `header.evaluatedAt` | ISO 8601 local time |
| `columns` | Column state[] |
| `rows` | Row[] |
| `editable` | bool (cell has `edit:`) |
| `query` | cell text when editable (for "Apply to selected") |

## Tree cache (server, in memory)

`sha → (Doorstop tree, temp folder)`, at most 32 entries, least recently used
evicted with its temp folder deleted; all deleted at server shutdown.
