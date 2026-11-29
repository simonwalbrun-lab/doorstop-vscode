<!-- markdownlint-configure-file { "MD024": { "siblings_only": true } } -->
# Filters and Batch Edit

Query items with YAML filters, like Obsidian Bases, in a filter notebook. Each cell is one filter; running it lists the matching items as a table. A batch edit changes the matched items. For filters over the git history see [Test Report Matrix](test-report-matrix.md).

![Filter notebook with a nested filter and its result table](../images/13_filter_view.png)

## How to use

1. Run **Doorstop: New Filter Notebook**. The new notebook (`*.doorstop-filter`) starts with a cheat sheet, two filter examples and a [matrix](test-report-matrix.md) example.
2. Write a filter in a cell, e.g. `reviewed == false`, and run it with ▶ or `Ctrl+Enter`. `Ctrl+Space` completes keys, attributes, operators, document prefixes, UIDs and existing values. More in [Examples](#examples) and the [Reference](#reference).
3. Click a UID in the result to open the item. Click **Open as document** to edit all matched items in a [Document View](document-view.md).
4. To change the matched items, add an `edit:` list next to `filters:` (see [Batch edit](#batch-edit)), run the cell, tick the rows to change, press **Apply to selected** and confirm.

## How it behaves

### Notebook, cells and results

- Each code cell holds exactly one filter, written in YAML. `#` starts a comment.
- Running a cell sends its text to the Doorstop server, which checks it against every item of the project as stored on disk. Running only reads, and only that cell's output changes.
- The result is a table, sorted by document and then by level. Click a UID to open the item; if the item was deleted in the meantime, a message says so. A filter that matches nothing says that no items matched.
- The notebook file stores your filters, not their results. Reopening a notebook shows the cells without output until you run them.

### How conditions match

| Situation | Result |
| --- | --- |
| The item does not have the attribute | Comparisons, `contains`, `startsWith` and `isNotEmpty()` do not match; `isEmpty()` matches |
| Wrong type (e.g. a text compared with `>` to a number) | Does not match |
| `contains` on a text | Case-sensitive part of the text |
| `contains` on a list (`links`, custom lists) | The list has that entry |
| `level` compared with a value | Compared as Doorstop levels, so `"1.10"` is after `"1.9"`. Write levels as text in quotes |
| `hasChild` on an item nobody links to | Does not match |
| `hasParent` with a link to an unknown UID | That link is ignored |

A missing attribute never causes an error, so you can filter on custom attributes that only some items have.

"Child" means an item that links to this one; "parent" means an item this one links to.

### Groups

- `and:` - all entries must match.
- `or:` - at least one entry must match.
- `not:` - none of the entries may match.
- `hasChild:` / `hasParent:` - one filter that at least one direct child / parent must match. To combine several conditions there, nest a group: `hasChild: {and: [...]}`.

Groups take a list of conditions or further groups, nested to any depth. Each group mapping has exactly one key, and a group list must not be empty.

### Columns

Without `order:`, the table shows UID, document, level and header. To choose the columns, wrap the filter in `filters:` and list them under `order:`. UID always comes first; `uid` in the list is ignored.

## Examples

```yaml
# Everything that has not been reviewed yet
reviewed == false
```

```yaml
# Draft tests with their status and owner as columns
filters:
  and:
    - document == "TST"
    - status == "draft"
order: [status, owner, header]
```

```yaml
# REQ items that have an approved child
and:
  - document == "REQ"
  - hasChild: status == "approved"
```

```yaml
# Items in REQ or SYS without a ref, at level 2 or deeper
and:
  - or:
      - document == "REQ"
      - document == "SYS"
  - ref.isEmpty()
  - level >= "2"
```

```yaml
# Items with at least one child, where every child is approved
and:
  - not:
      - hasChild:
          not:
            - status == "approved"
  - hasChild: uid != ""
```

```yaml
# Exactly these items
uid in ["REQ-001", "REQ-002"]
```

## Batch edit

### How it behaves

Add an `edit:` list next to `filters:` to change the matched items. The cell's result then has a checkbox in every row (all ticked at first, plus one box to tick or untick all) and an **Apply to selected** button. Without an `edit:` section the result has no checkboxes.

When you press **Apply to selected**:

1. Nothing ticked: "Nothing selected." Nothing happens.
2. An open Markdown or YAML file has unsaved changes: you are asked to save or discard them first, and nothing is written. Notebook cells and untitled files do not count.
3. A dry run counts what would happen, and a dialog asks "Apply … to N items? X will change, Y will be skipped" (with `force`: also how many existing items will be overwritten). **Cancel** leaves every file unchanged.
4. The edit is written through Doorstop. Only the targeted field changes (or only the new item is created); every other attribute keeps its value.
5. A summary shows "X changed, Y skipped, Z failed". **Show details** lists every item with its status and reason.
6. The Explorer, open Document Views and problems update by themselves.

Operations run in the listed order on each item. An item that no longer exists, or fails to write, is skipped without stopping the others, and its file is never left half-written. An invalid `edit:` section shows an error instead of a table and writes nothing. Only one batch edit runs at a time.

### Values

Write values like in filters: text in double quotes (single quotes work too), including levels (`level: "1.10"`) and document prefixes (`document: "TST"`). Numbers, `true`/`false` and dates (`2026-11-30`, stored as a date) are written without quotes. Unquoted text, or a level written as a number, is rejected with a message asking for double quotes. Field and operation names are never quoted.

Autocomplete (`Ctrl+Space`) offers the operations, field names, values the field already has, and document prefixes. Fields that have a value list in `doorstop.quickEntry.valueLists` are offered only those values.

### Operations

| Operation | Example | Changes | Skips an item when |
| --- | --- | --- | --- |
| `set` | `set: {testrun: "TR-1", priority: 2}` | the value of each named field | it does not have the field |
| `add` | `add: {result: "open", runs: []}` | adds each named field; `[]` creates an empty list | it already has the field |
| `remove` | `remove: obsolete` or `remove: [a, b]` | removes the named fields | it does not have the field |
| `appendEntry` | `appendEntry: {testruns: "TR-2"}` | adds the entry at the end of the list, unless it is already there; a missing field becomes a one-entry list | the field is not a list |
| `removeEntry` | `removeEntry: {testruns: "TR-1"}` | removes every occurrence of the entry | the field is missing, not a list, or lacks the entry |
| `reset` | `- reset` | sets the fields listed in the document's attribute defaults (`.doorstop.yml` → `attributes: defaults:`) back to those defaults | its document has no attribute defaults |
| `generateChildren` | `generateChildren: {document: "TST", force: false, blank: false}` | creates one linked child item per ticked item | see below |

`set: {field: []}` empties a list field.

Allowed fields: custom fields with every operation, and the standard attributes `active`, `normative`, `derived`, `level`, `text` and `ref` with `set` only. `uid`, `links`, `header` and `reviewed` cannot be changed; the message says why.

### Generate children

`generateChildren` must be the only operation in the section. For every ticked item it creates a new item in a child document, linked to the ticked item:

- All ticked items must come from the same document.
- The child item gets the parent's number with the child document's prefix, separator and digit count (e.g. `REQ-007` → `TST-007`).
- `document:` names the child document. It is required when the document has several child documents; a document without child documents is refused.
- `force: true` replaces a child that already exists with that UID (listed as overwritten). Without it, such items are skipped with "UID exists".
- `blank: true` gives the new children the next free numbers of the child document instead, in table order. `force` then has no effect.

```yaml
filters: document == "REQ"
edit:
  - generateChildren: {document: "TST"}
```

### Example: start a test run

```yaml
filters:
  and:
    - document == "TST"
    - status == "ready"
order: [testrun, testruns]
edit:
  - set: {testrun: "TR-2026-11"}
  - appendEntry: {testruns: "TR-2026-11"}
```

## Reference

```text
cell        := filter
             | { filters: filter, order: [attribute, ...], edit: [operation, ...] }   # order and edit optional

filter      := condition
             | { and:       [filter, ...] }
             | { or:        [filter, ...] }
             | { not:       [filter, ...] }
             | { hasChild:  filter }
             | { hasParent: filter }

condition   := attribute OP value
             | attribute in [value, ...]
             | attribute.contains(value) | attribute.startsWith(value)
             | attribute.isEmpty() | attribute.isNotEmpty()

OP          := ==  !=  <  <=  >  >=
value       := "text" | 'text' | number | true | false | null
attribute   := uid | document | level | header | text | ref
             | active | normative | derived | reviewed | links
             | any custom attribute (letters, digits, _ and -, e.g. invented-by)
```

Anything else - unknown keys, other function names, arithmetic, `&&`, `||`, `!` - is rejected with an error that names the problem. A `filters:` mapping may hold only `filters`, `order` and `edit`.
