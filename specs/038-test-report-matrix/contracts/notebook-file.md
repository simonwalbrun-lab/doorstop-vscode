# Contract: Filter Notebook File – Matrix Cells

Extends `specs/022-filter-notebooks/contracts/notebook-file.md`.

```json
{
  "cells": [
    { "kind": "markdown", "value": "# Doorstop filter …" },
    { "kind": "filter", "value": "reviewed == false\n" },
    {
      "kind": "matrix",
      "value": "filter: active == true\ncolumns:\n  commits: true\n  last: 5\nshow: reviewed\n",
      "output": { "header": { "at": "…" }, "columns": [], "rows": [], "editable": false }
    }
  ]
}
```

- `kind: "matrix"` ↔ code cell with language `doorstop-matrix`.
- `output` is the last run's result (data-model "Matrix result"); absent when
  the cell never ran or its last run failed. It is restored as the cell's
  output on open.
- Filter cells still store no output (spec 022 FR-014).
- Older extension versions read `kind: "matrix"` as a filter cell and drop
  `output`; nothing else breaks.

Renderer payload: mime `application/vnd.doorstop.matrix+json`, drawn by
`src/webview/filterResults/renderer.js`. Messages posted back:

| Message | Effect |
| --- | --- |
| `{type: "open", path}` | open item (existing) |
| `{type: "copy", uids: string[]}` | clipboard ← `uids.join(", ")`, info message |
| `{type: "apply", query, uids}` | existing batch flow (spec 036) |
