# Contract: Step Script (YAML, version 1)

One file per run. Written by the recorder ([mcp-tools.md](mcp-tools.md)) and
the replay, read by the replay. Meant to be read and edited by hand.

```yaml
version: 1
fixture: regression
goal: try to break the item lifecycle          # exploratory runs only
recorded:                                      # information, never compared
  at: 2026-12-01T10:15:00Z
  vscode: 1.106.0
steps:
  - action: { kind: tree.contextMenu, path: [REQ, REQ-001], entry: Add Item }
    observations:
      - area: tree
        check: true
        value: |
          - tree "Explorer":
            - treeitem "REQ" [expanded]:
              - treeitem "REQ-001"
              - treeitem "REQ-011"
      - area: file
        path: REQ-011.yml
        check: false
        value: |
          active: true
          ...
  - action: { kind: command.run, id: doorstop.deleteItem }
    error: "target not found: quick pick"      # the action failed while recording
    observations: []
findings:
  - description: Deleting an item leaves its link in REQ-002.
    checks: [s1.o1, s4.o2]
```

## Rules

- `version` must be `1`. `fixture` must match `^[a-z0-9-]+$` and exist under
  `testdata/`.
- `action` must be a valid action ([actions.md](actions.md)).
- `check` defaults to `false` when missing.
- Observation references are `s<step>.o<observation>`, both 1-based.
- `value` strings use `\n` line endings; the recorder writes multi-line values
  as `|` block scalars.

## Replay

1. Validate the whole file. On the first error, stop before launching and
   report `<file>:<line>: <message>`.
2. Launch from `fixture`.
3. For each step: perform `action`.
   - Recorded without `error`, but the action fails now: fail.
   - Recorded with `error`, but the action succeeds now, or fails with a
     different message: fail.
4. Read every observation of the step. For each with `check: true`, compare
   `value` for exact equality. The first difference fails with:

   ```text
   step 3, s3.o1 (tree): recorded value differs from actual value
   --- recorded
   …
   +++ actual
   …
   ```

5. Attach the replay's own step script (actual values) to the test result.
