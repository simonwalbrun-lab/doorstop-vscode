# Doorstop Requirements Management for VS Code

Manage, view and navigate [Doorstop](https://doorstop.readthedocs.io/) requirements without leaving VS Code.
Every Doorstop command is available where you need it: in the explorer, in the editor and on a visual canvas.

<img src="media/promotion/01_overview.png" alt="Overview: explorer, canvas, editor and problems panel" width=600>

## Quick Start

1. Install the [Python extension](https://marketplace.visualstudio.com/items?itemName=ms-python.python) and select a Python ≥ 3.9 environment
2. Open a git folder, with or without an existing Doorstop project
3. Accept the offer to install `doorstop-vscode-server` into that environment
4. Open the **Doorstop** view in the side bar - or **Create Document** to start

Step-by-step instructions with screenshots: [User Guide](doc/user-guide.md)

## Features

### Explorer

All documents and items in the side bar.

<img src="media/promotion/08_explorer_view.png" alt="Doorstop explorer" width=600>

- Items ordered by level, one list per document
- Add, Derive, Review, Link and Clear Suspect per item
- Disable/enable a document with the eye button on its row (adds/removes Doorstop's `.doorstop.skip`; disabling also disables child documents); disabled documents are not validated or modified, which speeds things up
- **Commands** view: Create, Reorder, Import, Export, Publish
- **Generate Status Report**: Mermaid charts of items, problems, changes

<img src="media/promotion/06-treeview-navigation.gif" alt="Explorer navigation" width=600>

### Document View

Edit a whole document as one markdown file - no YAML.

- **Open as document** on a document, section or filter result
- `Ctrl+S` writes only changed items, through Doorstop
- Deletions ask first; broken blocks get a quick fix
- **+ New item below** inserts items in place
- Review, Derive, Link, problems and `F12` work inline
- Show extra header fields via `doorstop.documentView.fields`

### Canvas

Place requirements on a canvas and work with them visually.

<img src="media/promotion/00_canvas_with_ghost.gif" alt="Canvas with ghost preview" width=600>

- Add, create linked and remove items
- Create and remove links
- Ghost preview of every linked item
- Grid or hierarchical auto layout
- *Doorstop: New Diagram* creates one; `*.doorstop.json` reopens it

### Problems & Quick Fixes

Doorstop's own validation, inline at the affected field.

<img src="media/promotion/09_problem_report.png" alt="Doorstop problems in the Problems panel" width=600>

- **Do Review** and **Clear Suspect Link(s)** via `Ctrl+.`
- Checks in the background on save; **Refresh** re-checks
- The eye button in the tree view cycles **Automatic** / **On demand** / **Off** (`doorstop.problemReporting`)

<img src="media/promotion/08_review_and_clear.gif" alt="Quick fix: Do Review and Clear Suspect Link" width=600>

### Navigation & Traceability

- `F12` jumps to a linked item, `Shift+F12` lists references
- Call hierarchy traces items up- and downstream

<img src="media/promotion/10_editor_in_editor_references.png" alt="Peek references of a requirement" width=600>

<img src="media/promotion/12_refence_call.png" alt="Call hierarchy of a requirement" width=600>

### Editor Integration

- **CodeLens:** derive a downstream requirement in one click
- **IntelliSense:** autocomplete links, recent items first
- **Quick entry:** field values from team value lists, the current date and time, or values other items already use; also in document views, and filter notebooks respect the lists
- **Hover:** preview any linked item

<img src="media/promotion/05_autocomplete.gif" alt="Autocompletion of links" width=600>

### Test Reports: Checkboxes and Attachments

- **Checkboxes:** click inside `[ ]` of a task in an item's text to tick it; click again to untick. Undo works; save as usual. Also in document views
- **Attachments:** paste files copied in the file manager, a screenshot, or drag files in while holding **Shift** (without Shift VS Code opens the file). Each file lands in the document's `assets` folder, which `doorstop publish` includes, and a link is inserted at the cursor
- **Object storage:** set `doorstop.attachments.storage` to `objectStorage` to upload files above `doorstop.attachments.objectStorage.thresholdMB` to MinIO, Garage or another S3-compatible store. Run *Doorstop: Set Object Storage Credentials* once; keys stay in VS Code's secret storage. Set `doorstop.attachments.objectStorage.endpoint` (and `.region`) in your User settings: a workspace cannot choose where your credentials are sent. Links are `{endpoint}/{bucket}/{key}`, so the bucket must be readable by everyone who reads the reports, or set `doorstop.attachments.objectStorage.publicUrl` to the address readers use
- **Garage:** endpoint is the S3 API port (default `http://localhost:3900`), `region` must equal Garage's `s3_region` (commonly `garage`), and `publicUrl` is the bucket's website endpoint, e.g. `http://reports.web.garage.localhost:3902`, after `garage bucket website --allow reports`

### Filter Notebooks

Query items with YAML filters, like Obsidian Bases. Run a cell, get a table.

<img src="media/promotion/13_filter_view.png" alt="Filter notebook with a nested filter and its result table" width=600>

- Groups: `and:`, `or:`, `not:`, `hasChild:`, `hasParent:`
- Operators: `==` `!=` `<` `<=` `>` `>=`, `.contains()`, `.startsWith()`, `.isEmpty()`, `.isNotEmpty()`
- Works on built-in and custom attributes; levels as strings
- `order: [status, owner]` picks the table columns
- Autocomplete for keys, attribute names, operators, document prefixes, UIDs and existing custom values
- **Open as document** edits the matched items
- **Batch edit**: add `edit:` next to `filters:` (`set`, `add`, `remove`, `appendEntry`, `removeEntry`, `generateChildren`) with text values in double quotes like in filters (`set: {testrun: "TR-1"}`), tick rows, press **Apply to selected**; you confirm the counts first
- *Doorstop: New Filter Notebook* starts with a cheat sheet

### Test Report Matrix

A notebook cell in the language `doorstop-matrix` shows which results each test spec had at each repository state, and whether they were still valid there. Rows are the items the filter matches; columns are commits.

```yaml
filter: document == "TSPEC"
columns:
  tags: "release/*"     # also merges: true, commits: true, hashes: ["3f2a9c1"]
  last: 8
validity:
  and:
    - suspect == false  # the linked item did not change since the link was stamped
    - run_date > "1.1.2025"
    - hw_rev >= "1.0"   # dotted numbers compare as versions
show: result
```

- Each cell shows the `show:` field as it was at that commit: green when it meets `validity:`, yellow when not (the tooltip says why), blank when there is no value
- `scope: {at: release/1.0}` takes the rows from another state (default `HEAD`)
- **Copy UIDs** puts the rows on the clipboard as a run list; `edit:` (e.g. `- reset` to the document's attribute defaults) works like batch edit
- Hover help, autocomplete and squiggles for every key; named presets in `doorstop.matrix.presets`
- The result is saved with the notebook; past commits are read from git without touching your working copy

### Comments on Items (GitHub / GitLab Issues)

Discuss items next to the repository, with or without VS Code. Every issue whose title matches the naming template for an item (default `{uid}:{summary}`, e.g. `REQ-001: wording`) is shown as a comment thread at the top of that item's file. A reply in VS Code becomes a comment on the issue, and a comment written in the browser shows after **Doorstop: Refresh Issue Comments**. Click **+** in the gutter of an item file to start a discussion: you are asked for the summary and the labels, and a new issue is created. The issue holds the item file as it is saved, and your text becomes its first comment.

- The tracker is the repository's `origin` remote
- Sign-in uses VS Code's accounts. The extension never stores a token, and sends it only to the host its sign-in belongs to:
  - **github.com**: nothing to set up. VS Code asks to sign in to GitHub (access to your repositories, scope `repo`)
  - **GitHub Enterprise** (GHE.com or Server): add the host to VS Code's `github-enterprise.uris` (on VS Code before 1.141, `github-enterprise.uri`)
  - **gitlab.com and self-hosted GitLab**: install the [GitLab Workflow](https://marketplace.visualstudio.com/items?itemName=GitLab.gitlab-workflow) extension, run **GitLab: Authenticate** for your instance (self-hosted: a personal access token with scope `api`), then allow Doorstop access when asked
- Buttons on a thread: **Open in Browser** opens the issue page, and **Close Issue** closes an open issue. Reopening and relabelling are done in GitHub or GitLab
- A reply or new issue that could not be sent (for example offline) stays in the thread as **Not sent**. Click **Resend** on it to send the same text again
- Closed issues are hidden by default, and a label filter shows only the discussions you want
- Needs a trusted workspace. Turn it off with `doorstop.issueComments.enabled`

### Publish

- HTML, LaTeX and **PDF**, per document or all at once
- Traceability matrix includes cross-document links
- Same output in CI - see [Publish as PDF](doc/publish-pdf.md)

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `doorstop.problems` | all on | Problem kinds to show |
| `doorstop.newDocument.itemFormat` | `yaml` | Item format for new documents |
| `doorstop.newDocument.separator` | none | UID separator, e.g. `REQ-001` |
| `doorstop.newDocument.digits` | `3` | UID digits for new documents |
| `doorstop.publish.template` | Doorstop's | Template from the document's `template` folder |
| `doorstop.publish.noChildLinks` | off | Doorstop's `--no-child-links` |
| `doorstop.documentView.fields` | none | Header fields editable in document views |
| `doorstop.problemReporting` | Automatic | `Automatic`, `On demand` or `Off` |
| `doorstop.foldYamlHeaderOnOpen` | off | Fold the YAML header of Markdown items on open |
| `doorstop.quickEntry.valueLists` | none | Values offered for a field, e.g. `{"status": ["Draft", "Approved"]}`; best in `.vscode/settings.json` |
| `doorstop.quickEntry.dateTimeFields` | none | Fields offered the current date and time (`YYYY-MM-DDThh:mm`) |
| `doorstop.quickEntry.suggestUsedValues` | on | Offer values used in other items for fields without a value list |
| `doorstop.matrix.presets` | none | Named matrix cell sections, picked with `preset: <name>`; best in `.vscode/settings.json` |
| `doorstop.attachments.storage` | `assets` | `assets` or `objectStorage` for pasted/dropped files |
| `doorstop.attachments.objectStorage.thresholdMB` | `10` | Larger files go to object storage; `0` = all |
| `doorstop.attachments.objectStorage.endpoint` / `.bucket` / `.prefix` / `.region` | none / none / none / `us-east-1` | Where uploads go; `endpoint` and `region` are User settings only, workspace values are ignored |
| `doorstop.attachments.objectStorage.publicUrl` | none | Address links point to, e.g. Garage's website endpoint |
| `doorstop.issueComments.enabled` | on | Issue comments in item files; off means no sign-in and no requests |
| `doorstop.issueComments.titleTemplate` | `{uid}:{summary}` | Issue title for an item; must contain `{uid}` |
| `doorstop.issueComments.labels` | none | Default labels for issues created from VS Code (changeable per issue) |
| `doorstop.issueComments.state` | `open` | `open`, `closed` or `all` issues |
| `doorstop.issueComments.filterLabels` | none | Show only issues with at least one of these labels |
| `doorstop.timing.enabled` | off | Timing log, for extension developers |

## Requirements

- VS Code ≥ 1.97 with the Python extension
- Python ≥ 3.9 with `doorstop-vscode-server` ≥ 0.4.0 (installed on request)
- Node.js ≥ 18 - only for PDF publishing

## Links

[User Guide](doc/user-guide.md) · [Changelog](CHANGELOG.md) · [Issues](https://github.com/simonwalbrun-lab/doorstop-vscode/issues) · [License](LICENSE.md)
