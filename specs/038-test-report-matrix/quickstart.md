# Quickstart: Test Report Matrix

Validates the feature end to end. Cell syntax:
[contracts/matrix-cell.md](contracts/matrix-cell.md); responses:
[contracts/matrix-api.md](contracts/matrix-api.md).

## Prerequisites

- Extension built (`npm run compile`), server installed in `.venv`, git on PATH.
- A scratch git repository with a Doorstop project. Build it (PowerShell):

```powershell
mkdir $env:TEMP\matrix-demo; cd $env:TEMP\matrix-demo; git init
doorstop create REQ ./reqs/req; doorstop create TSPEC ./reqs/tspec --parent REQ
doorstop add REQ; doorstop add TSPEC; doorstop add TSPEC
doorstop link TSPEC001 REQ001
git add -A; git commit -m init; git tag release/1.0
# give TSPEC001 `result: "pass"` in its item file
git commit -am "result"; git tag release/1.1
# change REQ001's text, then:
git commit -am "req change"; git tag release/1.2
```

Open the folder in the Extension Development Host.

## Scenarios

| # | Do | Expect | FRs |
| --- | --- | --- | --- |
| 1 | Command Palette → "Doorstop: New Filter Notebook" | Last cell is a matrix cell (language `doorstop-matrix`, YAML colours); running it unedited shows a table | 001, 021 |
| 2 | New matrix cell: `filter: document == "TSPEC"`, `columns: {tags: "release/*"}`, `show: result`; run | Header: short SHA of HEAD, `tags release/*`, 2 rows, 3 columns, time. Columns `release/1.0 … 1.2` oldest left; TSPEC001 empty at 1.0, `pass` at 1.1 and 1.2 | 002, 004–007, 011, 012 |
| 3 | Add `validity: suspect == false`; run | TSPEC001 green at 1.1, yellow at 1.2; tooltip "suspect link to REQ001" | 008, 009 |
| 4 | Click `TSPEC001` | Item file opens | 012 |
| 5 | Replace columns with `{commits: true, last: 2}`; run | The two newest commits as columns, short SHAs except tagged ones | 005 |
| 6 | Save, close, reopen notebook | Matrix output still shown; filter cell outputs are not | 013 |
| 7 | Click "Copy UIDs" | Clipboard: `TSPEC001, TSPEC002` | 014 |
| 8 | Add `edit: [{set: {status: "retest"}}]`, run, tick TSPEC002, Apply | Confirmation, then TSPEC002 has `status: "retest"` | 015 |
| 9 | Type `columns: {tag: 5}` | Squiggle on line of `tag`, message names `tags`; running shows the same, no table, no stack trace | 017, 019, 020 |
| 10 | Hover `validity` | Description from the schema | 017 |
| 11 | Ctrl+Space after `show: ` and after `document == "` | Field names; document prefixes | 018 |
| 12 | Setting `doorstop.matrix.presets: {"rel": {"columns": {"tags": "release/*"}}}`; cell `preset: rel` + `show: result` | Same columns as scenario 2; unknown preset name lists `rel` | 016 |
| 13 | `scope: {at: release/1.1}` | Header SHA = release/1.1; no column after it | 004 |
| 14 | Run `git status` after all scenarios | Only your manual edits; nothing from the matrix | — |

## Automated

```powershell
cd server; ..\.venv\Scripts\python -m pytest tests/test_matrix.py tests/test_filter.py tests/test_batch.py
cd ..; npm test -- --label filterNotebook
```
