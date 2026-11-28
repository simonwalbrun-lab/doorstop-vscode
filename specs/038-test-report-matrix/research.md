# Research: Test Report Matrix

All Technical Context unknowns are resolved below. Each entry: decision,
rationale, alternatives rejected.

## R1 – Reading the project at a past commit

**Decision**: The server runs `git archive <sha> -- <project prefix>` and
unpacks the tar stream (Python `tarfile`) into a temporary folder, then builds a
Doorstop tree there with `doorstop.build(root=…)`, exactly as `load_tree` does
for the working copy. Trees are cached per commit SHA (a commit never changes);
the cache holds at most 32 trees and deletes the temp folder of an evicted tree.
`<project prefix>` comes from `git rev-parse --show-prefix` in the project root,
so a Doorstop project in a sub-folder of the repository works.

**Rationale**: Doorstop parses the files, computes link stamps and sorts levels
(constitution I, II). `git archive` only reads the object store: no checkout, no
index change, no `.git/worktrees` entry, so the working copy is never touched
(spec FR-005 assumption, SC-001). The SHA cache makes a re-run of the same
matrix fast.

**Alternatives rejected**:
- `git worktree add` per commit: writes into `.git`, slower, needs cleanup on crash.
- Reading blobs with `git cat-file` and parsing YAML ourselves: re-implements
  Doorstop item loading and stamp computation (violates II).
- GitPython / pygit2: new dependency for what three `git` commands do (IV).

## R2 – Running git

**Decision**: `subprocess.run(["git", "-C", root, …], check=False, capture_output=True,
timeout=60)` with argument lists only (no shell); user-supplied refs, tags
patterns and hashes are passed after validation against
`^[\w./*@^~{}-]+$` and never start with `-`. Errors map to typed responses:
`NOT_A_GIT_REPOSITORY`, `GIT_NOT_FOUND`, `UNKNOWN_REF` (names the ref and
suggests `HEAD` or `git tag`), `SHALLOW_HISTORY` (commit missing in a shallow
clone).

**Rationale**: git is already required to have a history at all; the CLI is on
every CI runner (ubuntu, windows). Argument lists plus ref validation keep cell
text from becoming options or commands (constitution IX).

## R3 – Rows and `scope.at`

**Decision**: `scope.at` (tag, branch or hash) defaults to `HEAD` and is resolved
to a full SHA once per run. Rows are the items of the tree at that SHA matching
`filter`, ordered like the filter result (document order, then Doorstop's level
order). The UID link opens the file of the same item in the working copy
(its path relative to the archive root, joined with the project root); if the
file is gone, the existing "Item no longer exists" message appears.
Columns are restricted to commits reachable from `scope.at`, except explicit
`hashes`, which are used as given.

**Rationale**: The header must show a SHA (spec FR-011), so the row set must
come from a commit, not from uncommitted files. Reachability is what "scope
limited to a specific state" means for history.

## R4 – Column axes

**Decision** (all from `scope.at`, union, de-duplicated, ordered oldest →
newest by `git rev-list --topo-order --reverse`, then `last` keeps the newest N):

| Axis | Git |
| --- | --- |
| `tags: "release/*"` (string or list) | `git tag --list <pattern> --merged <at>` → commit of each tag; label = tag name |
| `merges: true` | `git rev-list --merges <at>` |
| `commits: true` | `git rev-list <at>` |
| `hashes: [..]` | `git rev-parse --verify <h>^{commit}` each |

A commit selected by several axes appears once; its label is the tag name if
it has a matching tag, else the short SHA. Only the columns that survive
`last` are built, so a run builds at most `last` trees (fewer when cached).

## R5 – Test runs axis (dropped)

The user dropped the "test runs" axis from the spec: finding runs needs one
tree build per commit that touched a row item, which is too slow on a real
history.

## R6 – Cell evaluation and validity

**Decision**: For each row × column, look up the row UID in the column's tree.

- Not in the tree → state `absent`, shown empty (FR-010).
- In the tree, `show` value empty or missing → state `empty`, shown "" (FR-010).
- Otherwise evaluate `validity` on that item in that tree: `valid` or
  `invalid`. No `validity` section → `valid`.

`validity` uses the filter compiler of spec 022 (`and` / `or` / `not`,
comparisons, methods) on the item as it is in that commit, plus one virtual
attribute:

- `suspect`: `true` when at least one of the item's links is suspect in that
  tree (the stored link stamp differs from the parent's current `stamp()`, as
  `routers/tree.py` already computes it); a dangling link counts as suspect.
  The spec writes the rule as `suspect == false`.

Causes for the tooltip: every leaf condition that evaluated false, as its
source text plus the item's actual value, e.g. `hw_rev >= "1.0" (hw_rev: "0.9")`,
`hw_rev missing`, `suspect link to REQ-004`. One cell shows one state
(FR-009); causes are only in the tooltip.

## R7 – Dates and versions in conditions

**Decision**: In `filter:` and `validity:` of a matrix cell:

- A quoted literal in date form — ISO `"2025-01-01"` or `"1.1.2025"`
  (day.month.year, as in the spec) — is compared as a date when the field
  value is a YAML date or text in one of those two forms; otherwise the
  condition is false and the tooltip names the field. Quoting keeps the
  existing grammar: no expression rewriting needed.
- When both sides are dotted numbers (`"1.10"`, `"1.9"`), they are compared as
  versions (number by number), so `"1.10" > "1.9"` is true.

Both rules are passed into the shared compiler as a `compare` parameter, used
by matrix cells only; filter cells (spec 022) keep their current semantics, so
no spec 022 FR changes.

**Alternative rejected**: changing the shared comparison for all filter cells
— would change spec 022 behaviour nobody asked for.

## R8 – `in` operator

**Decision**: Add `name in [lit, lit, …]` (ast `In` with a list of literals) to
the shared filter grammar; the user's example uses it
(`uid in ["TSPEC-001", "TSPEC-007"]`). It is a pure addition: every filter that
parsed before parses and behaves the same. Document it in
`specs/022-filter-notebooks/contracts/filter-syntax.md`.

Values keep the quoting rule of the existing filter grammar: text in double
quotes, as the spec's example now does; unquoted text gets the existing error
with the hint to quote it.

## R9 – `edit:` and `reset`

**Decision**: The matrix cell's `edit:` list is compiled by `compile_edit`
(spec 036). One operation is added: `reset`, written as a bare list entry
(`- reset`). It sets every field named in the item's document attribute
defaults (`.doorstop.yml` → `attributes: defaults:`) back to that default
value; an item whose document has no defaults is `skipped` with the reason
"document has no attribute defaults". "Apply to selected" posts to the existing
`POST /batch`; `_edit_of` recognises a matrix cell (top-level `columns:` key)
and takes its `edit:`. Rows are UIDs; batch edit works on the working copy as
always (unsaved-file check, dry run, confirmation, summary).

**Rationale**: Doorstop keeps defaults in `Document._attribute_defaults`
(private, Doorstop 3.2; pinned like the other private uses, comment
`ponytail:`). Spec FR-015 says "as batch edit does".

## R10 – Saving the output in the notebook

**Decision**: The notebook keeps `transientOutputs: true` (filter cells still
store no results, spec 022 FR-014). After a matrix cell runs, the extension
writes its result payload into the cell's metadata (`matrixOutput`) with
`NotebookEdit.updateCellMetadata`; the serializer stores it with the cell and
the deserializer rebuilds the output from it. The notebook becomes dirty only
when a matrix cell ran.

**Rationale**: transient outputs are not handed to the serializer, cell
metadata is. Storing a timestamped, SHA-pinned matrix does not present it "as
if current" (spec 022 FR-014): its header carries SHA and evaluation time.

## R11 – Cell language, highlighting, schema, hover, completion, validation

**Decision**:
- `contributes.languages`: `doorstop-matrix` (no file extensions; used only
  in notebook cells), `contributes.grammars`: scope `source.doorstop-matrix`
  whose only pattern includes `source.yaml` (VS Code's built-in YAML grammar).
- Schema: `schemas/doorstop-matrix.schema.json` (JSON Schema draft-07): every
  key with `description` and `examples`. The extension reads it for hover
  (FR-017) and key/value completion (FR-018). A server test loads the same file
  and checks the server accepts exactly the keys the schema lists, so the two
  cannot drift.
- Validation while typing: debounced (500 ms, constitution XI)
  `POST /matrix/check`, a route outside the request lock (in `_UNLOCKED_PATHS`
  like `/validate`), because untriggered background work must not hold it
  (constitution I); the server compiles the cell only
  (no git, no tree) and returns every error with a line number; the extension
  shows them as diagnostics on the cell. Running the cell does the same full
  check first and evaluates nothing when it fails (FR-019).
- Completion reuses `filterCompletion.ts`: expressions under `filter:` and
  `validity:` get the existing suggestions (attributes, operators, values,
  document prefixes), plus `suspect`; new: top-level and `columns:`/
  `scope:` keys from the schema, `show:` → field names, `preset:` →
  preset names.

**Rationale**: no YAML language-server dependency (IV); the server stays the
only parser (I).

## R12 – Presets

**Decision**: Setting `doorstop.matrix.presets` (resource scope, object:
name → mapping of cell sections). A cell names one with `preset: <name>`. The
extension sends the settings object with the request; the server takes the
named preset's sections and lets each section written in the cell replace the
preset's section of the same name. Unknown name → error listing the available
names. No presets are shipped.

## R13 – Long runs, cancellation, server lock

**Decision**: `POST /matrix` is one request per run (constitution XI). It
holds the request lock like every request (I). Tree builds run in the thread
pool; between two columns the route checks `request.is_disconnected()` and
stops with a `cancelled` response. The notebook's interrupt button aborts the
HTTP request (`AbortSignal`, existing `DoorstopServer.request` option);
notebook cells show their own running indicator, so no toast (VII exemption).

## R14 – Example cell in a new filter notebook (spec FR-021)

**Decision**: `doorstop.newFilterNotebook` appends one `doorstop-matrix` cell:

```yaml
# Matrix: every active item over the last 5 commits; green = no suspect link
filter: active == true
columns:
  commits: true
  last: 5
validity: suspect == false
show: reviewed
```

It uses only standard attributes, so it runs in any project with commits; in a
folder without git history it shows the "not a git repository" message. Spec
022 FR-002 gets "Superseded in part by 038 FR-021" (constitution workflow).
