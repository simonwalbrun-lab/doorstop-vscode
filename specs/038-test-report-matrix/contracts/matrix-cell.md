# Contract: Matrix Cell Syntax (`doorstop-matrix`)

Machine-readable form: `schemas/doorstop-matrix.schema.json` (every key has a
`description` used for hover). This page is the human-readable form.

```yaml
preset: release            # optional, name from doorstop.matrix.presets
scope:
  at: HEAD                 # tag | branch | hash; default HEAD
filter:                    # spec 022 filter grammar, plus `in`
  and:
    - document == "TSPEC"
    - uid in ["TSPEC-001", "TSPEC-007"]
    - result != "not_run"
columns:                   # union of the axes below; at least one axis
  tags: "release/*"        # glob or list of globs
  merges: true             # merge commits
  commits: false           # every commit
  hashes: ["3f2a9c1", "8b7e0d4"]
  last: 8                  # keep the newest N columns
validity:                  # filter grammar; matrix-only extras below
  and:
    - run_date > "1.1.2025"
    - hw_rev >= "1.0"
    - sw_rev != "1.3.5"
    - status == "pass"
    - suspect == false
show: result               # any field name
edit:                      # spec 036 operations, plus `reset`
  - reset
```

## Rules

| Key | Accepts | Error when |
| --- | --- | --- |
| `preset` | text | name not in settings (message lists names) |
| `scope.at` | ref matching `^[\w./@^~{}-]+$`, not starting with `-` | ref does not resolve (`UNKNOWN_REF`) |
| `filter`, `validity` | filter (string or `and`/`or`/`not` mapping) | parse error (spec 022 messages) |
| `columns.tags` | glob text or list of glob texts | — (no match → "no state matched") |
| `columns.merges`, `columns.commits` | `true` / `false` | other type |
| `columns.hashes` | list of 4–40 hex texts | hash does not resolve (`UNKNOWN_REF`) |
| `columns.last` | integer ≥ 1 | other |
| `show` | field name | missing |
| `edit` | spec 036 list; bare `reset` entry | spec 036 messages |

Unknown keys at any level → error naming the key and the allowed keys.

## Matrix-only expression extras (`filter`, `validity`)

- `suspect` — virtual boolean: `true` when at least one link of the item is
  suspect at that commit (dangling links count as suspect); write
  `suspect == false` to require current links.
- Quoted dates `"2025-01-01"` or `"1.1.2025"` are compared as dates against
  YAML dates or text in either form.
- Two dotted-number texts are compared as versions: `"1.10" > "1.9"`.

## Shared grammar addition (also in filter cells)

- `name in [lit, lit, …]` — true when the field value equals one of the
  literals. Added to `specs/022-filter-notebooks/contracts/filter-syntax.md`.
