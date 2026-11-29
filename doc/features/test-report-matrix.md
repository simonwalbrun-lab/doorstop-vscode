# Test Report Matrix

A matrix answers: "Which result did each test have at each repository state, and was that result still valid there?" It is a cell in a [filter notebook](filters.md) with the language `doorstop-matrix`. Rows are the items the filter matches; columns are commits. The matrix uses the [filter syntax](filters.md#reference).

![Test report matrix: rows of test items, columns of commits, green and yellow cells](../images/17_test_report_matrix.png)

## How to use

1. In a filter notebook, add a code cell and set its language to `doorstop-matrix` (the notebook from **Doorstop: New Filter Notebook** already contains an example).
2. Write the cell: `filter:` selects the rows, `columns:` the repository states, `show:` the field shown in each cell and `validity:` when a cell is green. Start from one of the [Examples](#examples); hover a key for help, `Ctrl+Space` completes keys and values.
3. Run the cell.
4. Hover a yellow cell to see why it is not valid. Click a UID to open the item.
5. Click **Copy UIDs** to copy the rows as a comma-separated run list.
6. Add an `edit:` list (e.g. `- reset` to the document's attribute defaults) to change the row items, like batch edit.

## How it behaves

### Rows

1. `scope.at` names the state the rows come from: a tag, a branch or a commit hash. The default is `HEAD`. It is resolved to one commit when the cell runs.
2. The project as it is in that commit is filtered with `filter:`. Each matching item becomes a row, sorted by document and then by level. Without `filter:`, every item is a row.
3. Each row shows the UID and the first line of the item's text (up to 60 characters). Clicking the UID opens the item's file in your working copy.

Rows come from a commit, not from your working copy: uncommitted changes to items are not in the matrix until you commit them.

### Columns

`columns:` chooses the commits. The axes are combined (a commit picked by several axes appears once), only commits reachable from `scope.at` are used (except `hashes`, which are used as given), and they are shown oldest on the left:

| Axis | Columns |
| --- | --- |
| `tags: "release/*"` | the commit of every tag matching the pattern (or list of patterns) |
| `merges: true` | every merge commit, e.g. merged merge requests |
| `commits: true` | every commit |
| `hashes: ["3f2a9c1"]` | the named commits |
| `last: 8` | keeps only the newest 8 of the columns above |

A column is labelled with its tag name if it has a matching tag, otherwise with the short commit hash. On a long history, combine `commits: true` with `last:`.

### Cells

For each column the extension reads the project as it was in that commit straight from git and evaluates every row there:

| What you see | Meaning |
| --- | --- |
| value, green | the item has the `show:` field in that commit and meets `validity:` |
| value, yellow | the item has the field but fails `validity:`; the tooltip lists the conditions that failed |
| empty, no color | the item exists in that commit but has no value for `show:` |
| empty | the item does not exist in that commit |

"Invalid" (yellow) is one state, whatever the reason; the reasons are only in the tooltip. Without `validity:`, every cell with a value counts as valid.

Reading the history never touches your working copy: no checkout, no change to the git index, nothing written to the repository. Commits already read are kept in memory (up to 32), so running the same matrix again is faster.

### Validity

`validity:` uses the filter syntax, with three additions that exist only in matrix cells (in `filter:` and `validity:`):

- **`suspect`** is `true` when at least one link of the item is suspect in that commit: the linked item (e.g. the requirement a test verifies) changed after the link was stamped. A link to an item that does not exist counts as suspect. Write `suspect == false` to require up-to-date links.
- **Dates**: a quoted date, `"2025-01-01"` or day.month.year `"1.1.2025"`, is compared as a date with item values written either way.
- **Versions**: two dotted numbers are compared as versions, so `"1.10" > "1.9"`.

A field used in `validity:` that the item does not have in that commit fails the condition, and the tooltip names the field.

### Header and saved result

The output starts with a header line: the commit `scope.at` resolved to, the axes, the number of rows and columns, and the time of evaluation. Unlike filter results, the matrix result is saved in the notebook file, so it is still there when you reopen the notebook.

### Run list and edits

- **Copy UIDs** puts the row UIDs on the clipboard as a comma-separated list, e.g. `TSPEC-001, TSPEC-007`, to hand to whoever runs the tests.
- With an `edit:` section, the rows get checkboxes and **Apply to selected** applies the edit to the ticked items, exactly like [batch edit](filters.md#batch-edit): unsaved-file check, confirmation with counts, summary. The edit changes the items in your working copy, not the history.
- `- reset` sets the fields listed in the document's attribute defaults (`.doorstop.yml` → `attributes: defaults:`) back to those defaults, e.g. to clear the last results before a retest. Items of a document without defaults are skipped.

### Presets

Teams usually reuse the same columns and validity rules. Store them once in the setting `doorstop.matrix.presets` (best in the workspace's `.vscode/settings.json`) and pick one with `preset: <name>`. Each section you write in the cell replaces the preset's section of the same name; the others come from the preset.

```json
"doorstop.matrix.presets": {
  "release": {
    "columns": { "tags": "release/*" },
    "validity": "suspect == false",
    "show": "result"
  }
}
```

```yaml
preset: release
filter: document == "TSPEC"   # columns, validity and show come from the preset
```

### Help while typing and errors

- Hover a key for its description; `Ctrl+Space` completes keys, document prefixes, preset names and field names.
- Mistakes are underlined while you type, and the whole cell is checked again before it runs.
- Errors state the cause and a way out, for example: an unknown key (the message lists the allowed keys), an unknown preset (lists the available names), a tag, branch or hash that does not exist.
- When no item matches `filter:` or no commit matches `columns:`, the output says so instead of showing an empty table.

## Examples

```yaml
# Release readiness: result per release tag, valid when the test is
# up to date with its requirement and was run this year on hardware 1.0+
filter: document == "TSPEC"
columns:
  tags: "release/*"
  last: 8
validity:
  and:
    - suspect == false
    - run_date > "1.1.2026"
    - hw_rev >= "1.0"
show: result
```

```yaml
# What changed in the last 10 merges: status of every active test
filter:
  and:
    - document == "TSPEC"
    - active == true
columns:
  merges: true
  last: 10
show: status
```

```yaml
# Compare two named builds, rows as of the release branch
scope: {at: release/1.0}
filter: uid in ["TSPEC-001", "TSPEC-007"]
columns:
  hashes: ["3f2a9c1", "8b7e0d4"]
show: result
```

```yaml
# Retest: tests whose requirement changed since the link was stamped.
# Copy UIDs for the run list, then reset their results.
filter:
  and:
    - document == "TSPEC"
    - suspect == true
columns:
  commits: true
  last: 1
show: result
edit:
  - reset
```

## Reference

| Key | Accepts | Meaning |
| --- | --- | --- |
| `preset` | text | Start from this preset in `doorstop.matrix.presets` |
| `scope.at` | tag, branch or commit hash | State the rows come from; default `HEAD` |
| `filter` | filter (one condition or `and`/`or`/`not`) | Which items become rows; default: all |
| `columns.tags` | pattern or list of patterns | Tagged commits as columns |
| `columns.merges` | `true` / `false` | Merge commits as columns |
| `columns.commits` | `true` / `false` | Every commit as a column |
| `columns.hashes` | list of 4–40 hex characters, in quotes | Named commits as columns |
| `columns.last` | whole number ≥ 1 | Keep the newest N columns |
| `validity` | filter, plus `suspect`, dates, versions | When a cell is green |
| `show` | field name | Field shown in each cell, e.g. `result`, `status`, `run` |
| `edit` | list of batch edit operations, plus `reset` | Edit applied to the ticked rows |

`columns` needs at least one axis, and `show` is required. Unknown keys at any level are errors.
