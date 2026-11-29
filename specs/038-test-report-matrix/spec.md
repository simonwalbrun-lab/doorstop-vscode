# Feature Specification: Test Report Matrix

**Feature Branch**: `038-test-report-matrix`

**Created**: 2026-11-09

**Status**: Implemented

**Input**: User description: "The test report matrix displays, in a VS Code notebook, which test results were available for each test specification at a given repository state and whether they were valid at that state. The test manager uses this to plan releases and retests. Included in the MVP: filter as a YAML cell, results as a table: rows = items, columns = repository states / filtered commits; five column axes: tags, MR merges, test runs, all commits, explicit commit hashes; validity: test spec changed (link stamp), maximum age, newer software or hardware version; selectable cell value, e.g. status; conditions based on spec and result fields, scope limited to a specific state; presets and JSON schema with autocomplete and validation; generate a partial run list from the results. Each cell is evaluated at the commit of its column and can be valid or not. 'Invalid' is a single state, whatever the cause; the applicable causes appear only in the tooltip. The UIDs can also be copied to the clipboard as a comma-separated list. How CI or testers process the list is not part of this feature. Validation, autocompletion and hover help for all entries: every key has a description shown as hover help; own cell language `doorstop-matrix` with YAML highlighting; autocompletion of keys and values with document prefixes, preset names and TSPEC field names, like the existing filter feature; validation while typing as squiggles and fully before execution; error messages state the cause and a way out, never a stack trace. Output: a table with a header line, saved in the notebook. Header: resolved state of scope.at (SHA), axis, number of rows and columns, time of evaluation. Rows: TSPEC UID and the first line of the spec text, truncated to 60 characters, sorted by level. Cell value: the field from `show`. Cell colour: green if valid, yellow if invalid; no result: no background colour; not present: empty." (Example cell and table: see Overview.)

## Clarifications

### Session 2026-11-09

- Q: Where do test results live (separate report items or fields on the spec)?
  → A: The matrix makes no assumption about the repository layout. Rows are
  exactly the items the `filter` matches; `show` and `validity` read fields of
  those items. Whether results sit in the spec item or elsewhere is the user's
  choice, expressed only through the filter.
- Scope rule: the spec covers only what the user described; nothing is added.
- Q: Is the UID in a row clickable? → A: Yes, it opens the item (FR-012).
- Q: How does the user get a matrix notebook? → A: No new command. Matrix
  cells live in the existing filter notebooks; the existing "new filter
  notebook" command (spec 022) also adds an example matrix cell to the
  notebook it creates (FR-001, FR-021).
- Q: Keep the "test runs" column axis? → A: No, dropped: finding runs needs a
  tree per commit that touched an item, which is too slow. Four axes remain.
- Q: How is the suspect condition written? → A: `suspect == false` (the item
  has no suspect link); values are quoted, dates too (`run_date > "1.1.2025"`).
- Q: Row order with several documents? → A: By document, then by level, like
  filter results (FR-012).
- Q: Require `last:` for `commits:` / `merges:` so one cell cannot block the
  server? → A: No; FR-005 stays as it is.

## Overview

Example matrix cell, from the user's description:

```yaml
filter:                      # rows: which items to include (and / or / not)
  and:
    - document == "TSPEC"
    - uid in ["TSPEC-001", "TSPEC-007"]
    - result != "not_run"
columns:                     # which commits become columns (union)
  tags: "release/*"          # tags only
  hashes: ["3f2a9c1", "8b7e0d4"] # hashes only
  merges: false              # include merge commits
  commits: false             # include every commit
  last: 8                    # limit of columns
validity:                    # when a cell is valid (and / or / not)
  and:
    - run_date > "1.1.2025"
    - hw_rev >= "1.0"
    - sw_rev != "1.3.5"
    - status == "pass"
    - suspect == false   # linked items need to be not suspect
show: result                 # result | executed_at | executed_by | run | tested_rev
edit:                        # edits per item: reset, set, add, remove, appendEntry, removeEntry
  - reset                    # sets item to default
```

Example output:

| id | v0.1 | v0.2 | v1.0 | v1.2 |
| --- | --- | --- | --- | --- |
| ST-001 | 01.10.2025 | 01.08.2026 | 01.08.2026 | 01.08.2026 |
| ST-002 | 01.11.2025 | 05.08.2026 | 05.08.2026 | 05.08.2026 |
| ST-004 | - | - | 01.10.2026 | 01.08.2026 |
| ST-009 | - | - | - | 01.11.2026 |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the filtered items across repository states (Priority: P1)

As a test manager, I want to write a matrix cell with a filter and column
axes, run it, and get a table with one row per matching item and one column
per selected repository state, each cell showing the chosen field of that
item at that state, so I can see which results existed at each release.

**Why this priority**: This is the core of the feature; everything else
builds on the table.

**Independent Test**: In a fixture repository with two release tags, run a
cell with `filter: document == "TSPEC"`, `columns: tags: "release/*"`,
`show: result`; confirm one row per TSPEC item, one column per tag, and each
cell holding the item's `result` value as it was at that tag.

**Acceptance Scenarios**:

1. **Given** a cell with `filter` and `columns`, **When** it runs, **Then**
   the output is a table with one row per item matching `filter` and one
   column per repository state selected by `columns`.
2. **Given** `show: executed_at`, **When** the cell runs, **Then** each cell
   shows the item's `executed_at` value at that column's state.
3. **Given** an item that did not exist at a column's state, **When** the
   cell runs, **Then** that cell is empty.
4. **Given** an item that existed at a column's state but has no value for
   the `show` field, **When** the cell runs, **Then** the cell shows "" with
   no background colour.
5. **Given** the cell ran, **When** the user reads the output, **Then** a
   header line shows the resolved state of `scope.at` (SHA), the axes, the
   number of rows and columns, and the time of evaluation.
6. **Given** the cell ran, **When** the user reads the rows, **Then** each
   row shows the item UID and the first line of its text truncated to 60
   characters, sorted by document, then by level.
7. **Given** the cell ran, **When** the user clicks a row's UID, **Then** that
   item's file opens in the editor.
8. **Given** the cell ran, **When** the notebook is saved and reopened,
   **Then** the output is still there.
9. **Given** `scope.at` names a repository state, **When** the cell runs,
   **Then** the conditions are evaluated at that state.
10. **Given** the user creates a new filter notebook with the existing
    command in the command panel, **When** it opens, **Then** it contains, next to the existing
    filter cells, an example matrix cell that runs without edits.
11. **Given** an existing filter notebook, **When** the user adds a cell and
    sets its language to `doorstop-matrix`, **Then** it runs as a matrix cell
    while the other cells keep running as filter cells.

---

### User Story 2 - See which cells are valid (Priority: P1)

As a test manager, I want each cell coloured green if valid and yellow if
invalid at its column's state, with the causes in the tooltip, so I see which
results no longer count.

**Why this priority**: Validity is what tells the test manager what must be
retested.

**Independent Test**: In a fixture where the item linked from TSPEC-002
changed after a tag, run a cell with `validity: suspect == false`;
confirm TSPEC-002 is green before the change and yellow after, and the
tooltip names the suspect link.

**Acceptance Scenarios**:

1. **Given** a `validity` section, **When** the cell runs, **Then** each cell
   is evaluated at its column's commit and is green if the item satisfies
   `validity` there and yellow if not.
2. **Given** an item with a suspect link (link stamp no longer matches) at a
   column's state and `suspect == false` in `validity`, **When** the cell
   runs, **Then** that cell is invalid.
3. **Given** a date condition such as `run_date > "1.1.2025"`, **When** the
   item's date is older, **Then** the cell is invalid (maximum age).
4. **Given** version conditions such as `hw_rev >= "1.0"` or
   `sw_rev != "1.3.5"`, **When** the item's version does not satisfy them,
   **Then** the cell is invalid.
5. **Given** a cell is invalid for several causes, **When** the user hovers
   it, **Then** the tooltip lists every applicable cause; the cell itself
   shows the single state "invalid".
6. **Given** `validity` uses nested `and` / `or` / `not`, **When** the cell
   runs, **Then** validity follows standard boolean logic.

---

### User Story 3 - Choose the repository states as columns (Priority: P1)

As a test manager, I want to choose the columns by tags, MR merges, all
commits or explicit commit hashes, limited to the last N, so the
matrix shows the states I am planning for.

**Why this priority**: Without columns there is no history to compare.

**Independent Test**: In a fixture with 2 tags, 3 merge commits and 10
commits, run one cell per axis and confirm the column count per axis; then
set `last: 2` and confirm only 2 columns remain.

**Acceptance Scenarios**:

1. **Given** `tags: "release/*"`, **When** the cell runs, **Then** each
   commit with a matching tag is a column.
2. **Given** `merges: true`, **When** the cell runs, **Then** each merge
   commit is a column.
3. **Given** `commits: true`, **When** the cell runs, **Then** every commit
   is a column.
4. **Given** `hashes: [...]`, **When** the cell runs, **Then** each named
   commit is a column.
5. **Given** several axes, **When** the cell runs, **Then** the columns are
   the union (OR) of the axes, each commit once, ordered oldest first.
6. **Given** `last: 8`, **When** more than 8 states match, **Then** only the
   last 8 are columns.

---

### User Story 4 - Generate a partial run list and edit the items (Priority: P2)

As a test manager, I want to copy the UIDs of the matrix rows as a
comma-separated list, and apply the cell's `edit:` list to those items, so I
can hand a partial run list to CI or testers and prepare the items for the
retest.

**Why this priority**: It turns the matrix into planning output, but needs
the table first.

**Independent Test**: Run a cell matching TSPEC-001 and TSPEC-007; copy the
UIDs; confirm the clipboard holds `TSPEC-001, TSPEC-007`. Add `edit: [reset]`,
apply it, and confirm both items are reset to defaults.

**Acceptance Scenarios**:

1. **Given** the cell ran, **When** the user copies the UIDs, **Then** the
   clipboard holds the row UIDs as a comma-separated list.
2. **Given** the cell has an `edit:` list, **When** the user applies it,
   **Then** each listed edit (`reset`, `set`, `add`, `remove`, `appendEntry`,
   `removeEntry`) is applied to the row items, as batch edit (spec 036)
   applies it.
3. **Given** `reset`, **When** it is applied, **Then** the item is set to its
   default.

---

### User Story 5 - Write cells with schema, completion, hover, validation and presets (Priority: P2)

As a test manager, I want completion, hover help and validation for every key
and value, and presets I can select by name, so I write a correct cell
without looking up the syntax.

**Why this priority**: Needed for usability; the matrix works without it.

**Independent Test**: Trigger completion in an empty matrix cell and confirm
all keys appear with descriptions; type an unknown key and confirm a squiggle
whose message names the cause and a fix; run the cell and confirm the same
message instead of a table.

**Acceptance Scenarios**:

1. **Given** a matrix cell, **When** the user reads it, **Then** it uses the
   cell language `doorstop-matrix` with YAML syntax highlighting.
2. **Given** the user hovers any key, **When** the hover appears, **Then** it
   shows the key's description from the schema.
3. **Given** the cursor is at a key or value, **When** completion is
   triggered, **Then** keys and values are offered, including document
   prefixes from the repository, preset names, and field names of the
   filtered items, like the existing filter feature.
4. **Given** an invalid entry, **When** the user types, **Then** a squiggle
   marks it.
5. **Given** an invalid cell, **When** the user runs it, **Then** the cell is
   fully validated first and the output states the cause and a way out,
   never a stack trace.
6. **Given** a preset name in the cell, **When** the cell runs, **Then** the
   preset's settings are used.

---

### Edge Cases

- `scope.at` or a hash does not resolve: the error names it and how to fix it.
- No item matches `filter`, or no state matches `columns`: the output says so
  instead of an empty table.
- A field used in `validity` is missing on an item at a state: the condition
  is not satisfied and the tooltip names the field.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A matrix cell MUST be a cell in the existing filter notebooks
  (spec 022) with the cell language `doorstop-matrix` and YAML syntax
  highlighting; matrix and filter cells MUST work side by side in one
  notebook. No separate notebook type or command is added.
- **FR-002**: Running a cell MUST output a table: rows = items matching
  `filter`, columns = repository states selected by `columns`.
- **FR-003**: `filter` MUST support conditions on item fields with nested
  `and` / `or` / `not`, like the existing filter feature (spec 022).
- **FR-004**: `scope.at` MUST select the repository state at which the
  conditions are evaluated.
- **FR-005**: `columns` MUST support the four axes tags (`tags`), MR merges
  (`merges`), all commits (`commits`) and explicit hashes (`hashes`),
  combined as OR, plus `last` to limit the number of columns.
- **FR-006**: Each cell MUST be evaluated at the commit of its column.
- **FR-007**: Each cell MUST show the value of the field named in `show`.
- **FR-008**: `validity` MUST support conditions on item fields with nested
  `and` / `or` / `not`, covering: suspect link (link stamp), maximum age
  (date comparison), and software or hardware version comparison.
- **FR-009**: A cell MUST be valid (green) or invalid (yellow); "invalid" is
  one state whatever the cause; the causes MUST appear only in the tooltip.
- **FR-010**: An item without a value for `show` at a state MUST show "" with
  no background colour; an item not present at a state MUST show an empty
  cell.
- **FR-011**: The output MUST have a header line with the resolved `scope.at`
  SHA, the axes, the number of rows and columns, and the time of evaluation.
- **FR-012**: Each row MUST show the item UID, clickable to open the item,
  and the first line of its text truncated to 60 characters; rows MUST be
  sorted by document, then by level, like filter results.
- **FR-013**: The output MUST be saved in the notebook.
- **FR-014**: The user MUST be able to copy the row UIDs to the clipboard as a
  comma-separated list.
- **FR-015**: The `edit:` list MUST apply the edits `reset`, `set`, `add`,
  `remove`, `appendEntry`, `removeEntry` to the row items, as batch edit
  (spec 036) does; `reset` sets the item to its default.
- **FR-016**: The cell MUST support presets selectable by name.
- **FR-017**: A schema MUST define every key, and every key MUST have a
  description shown as hover help.
- **FR-018**: Completion MUST offer keys and values, with document prefixes
  from the repository, preset names and field names of the filtered items,
  like the existing filter feature.
- **FR-019**: The cell MUST be validated while typing (squiggles) and fully
  before execution.
- **FR-020**: Error messages MUST state the cause and a way out and MUST
  never show a stack trace.
- **FR-021**: The existing "new filter notebook" command (spec 022) MUST add
  one example matrix cell to the notebook it creates, after the existing
  example cells; the example MUST run without edits.

### Key Entities

- **Matrix cell**: the YAML text (`scope`, `filter`, `columns`, `validity`,
  `show`, `edit`, preset name) and its saved output.
- **Row item**: an item matching `filter`; UID, first text line, level.
- **Column state**: a commit selected by `columns`.
- **Matrix cell value**: per row and column: the `show` value and the
  validity (valid / invalid / no value / not present), with causes.
- **Preset**: a named set of matrix cell settings.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For every cell of a fixture matrix, value and validity match a
  hand-computed expected table, with 0 mismatches.
- **SC-002**: A test manager can go from a question such as "what needs a
  retest for the next release?" to a copied UID list in under 2 minutes.
- **SC-003**: 100% of schema keys show hover help and are offered in
  completion.
- **SC-004**: Every invalid cell input yields a message with cause and way
  out; 0 stack traces shown.

## Assumptions

- The matrix makes no assumption about where results are stored; it only
  reads fields of the items the filter matches. Field names such as
  `result`, `run_date`, `hw_rev`, `sw_rev`, `status` are the user's own.
- The workspace is a git repository; reading past states does not change the
  working copy.
- How CI or testers process the copied list is out of scope.
- Reuses the filter feature (spec 022): its notebooks, its "new filter
  notebook" command, its clickable UIDs and its completion data; and batch
  edit (spec 036).
