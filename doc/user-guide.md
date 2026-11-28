<!-- markdownlint-configure-file { "MD024": { "siblings_only": true } } -->
# Doorstop for VS Code - User Guide

Written for extension version 0.5.0 plus the changes listed under "Unreleased" in the [changelog](../CHANGELOG.md) (e.g. the test report matrix).

This guide explains how to use each part of the extension and what it does on its own. For a one-page overview see the [README](../README.md).

![Overview: Doorstop explorer in the side bar, a canvas, a requirement in the editor and the Problems panel](../media/promotion/01_overview.png)

## Contents

- [Getting started](#getting-started)
- [Explorer](#explorer)
- [Document View](#document-view)
- [Canvas](#canvas)
- [Problems & Quick Fixes](#problems--quick-fixes)
- [Navigation & Traceability](#navigation--traceability)
- [Editor Integration](#editor-integration)
- [Attachments](#attachments)
- [Filter Notebooks](#filter-notebooks)
- [Test Report Matrix](#test-report-matrix)
- [Comments on Items (GitHub / GitLab Issues)](#comments-on-items-github--gitlab-issues)
- [Publish](#publish)
- [Settings](#settings)

## Getting started

The extension works on [Doorstop](https://doorstop.readthedocs.io/) projects: requirements stored as one file per item, grouped into documents, in a git repository.

![First start: the offer to install doorstop-vscode-server and the Doorstop view in the side bar](../media/promotion/14_getting_started.png)

### What you need

- VS Code 1.97 or later with the [Python extension](https://marketplace.visualstudio.com/items?itemName=ms-python.python)
- Python 3.9 or later, selected as the interpreter in VS Code
- The Python package `doorstop-vscode-server` 0.4.0 or later - the extension offers to install it
- Node.js 18 or later - only for publishing PDFs
- A folder under git version control

### How to use

1. Open a folder that is under git version control, with or without an existing Doorstop project.
2. Select a Python 3.9+ interpreter (Command Palette: **Python: Select Interpreter**).
3. If the interpreter does not have `doorstop-vscode-server` yet, a notification offers to install it. Click **Install**.
4. Open the **Doorstop** view in the activity bar. It has two parts: **Explorer** (documents and items) and **Commands** (project-wide actions).
5. In an empty folder, click **Create Document** in the **Commands** view, enter a prefix (e.g. `REQ`), pick a parent document or none, and choose the folder for the document.

### How it behaves

- In a folder that contains a Doorstop project (a `.doorstop.yml` file), the extension starts a local Doorstop server in the selected Python environment by itself. Every view reads and changes your requirements through this server, so all changes are made by Doorstop itself.
- In a folder without a project, nothing starts until you create the first document; then the extension connects without a window reload.
- **Create Document** refuses to run in a folder that is not under git version control and creates nothing.
- If the install fails, the notification says why; clicking **Install** again retries.
- Any operation that takes longer than one second shows a progress notification. **Doorstop: Restart Extension** restarts the server if something gets stuck.

## Explorer

The Explorer shows every document and its items in the side bar, ordered by level, and the Commands view next to it holds the project-wide actions.

![Doorstop Explorer with documents and their items](../media/promotion/08_explorer_view.png)

![Commands view with Create, Reorder, Import, Export and Publish](../media/promotion/07_explorer_commands.png)

### How to use

1. Click an item to open its file. Expand a document or a section to see the items below it.
2. Use the buttons on a row (hover over it):
   - **Add Item** (`+`) adds a new item to the document, after the selected item.
   - **Open as document** opens the document or section in the [Document View](#document-view).
   - **Show Call Hierarchy** shows what the item links to and what links to it (see [Navigation & Traceability](#navigation--traceability)).
   - **Link Items** links the item to another item you pick.
   - The eye button on a document row disables or enables that document.
3. Right-click an item for **Add Item**, **Derive Requirement**, **Review**, **Clear Suspect**, **Link Items** and **Add to Diagram**. Right-click a document for **Review** of the whole document.
4. Use the buttons in the Explorer title bar:
   - **Refresh** reloads the project and checks it for problems.
   - **Disable/Enable Auto-Reveal** controls whether the tree jumps to the item you open in the editor.
   - The **Problems** button cycles **Automatic** / **On demand** / **Off** (see [Problems & Quick Fixes](#problems--quick-fixes)).
   - **Fold YAML header on open** switches header folding for Markdown items (see [Editor Integration](#editor-integration)).
5. Click an entry in the **Commands** view:
   - **Create Document** - new document with prefix, parent and folder.
   - **Reorder Document** - automatic, or manual: you edit a generated index file and confirm **Apply Reorder**.
   - **Import** / **Export** - items from or to a file in a format Doorstop supports.
   - **Publish** - see [Publish](#publish).
   - **Generate Status Report** - a Markdown report with charts of items, problems and changes.
   - **New Diagram** - see [Canvas](#canvas).

![Navigating the Explorer: the tree follows the item opened in the editor](../media/promotion/06-treeview-navigation.gif)

### How it behaves

- **Add Item**, **Derive Requirement**, **Link Items**, **Review** and **Clear Suspect** write to the item files on disk; a new item opens in the editor.
- Disabling a document creates Doorstop's `.doorstop.skip` file in its folder. The document and all its child documents appear disabled; they are not checked for problems and the extension does not change them. Enabling removes the file for that document only - its children stay disabled. A child cannot be enabled while its parent is disabled.
- A `.doorstop.skip` file added or removed outside VS Code is picked up by the tree.
- With auto-reveal on, the tree selects the item of the file you open. The setting is kept across restarts.
- **Generate Status Report** checks the project, writes `doorstop-status.md` in the workspace root (overwriting an existing one) and opens it. It holds the generation time, items per document, problems per document and, in a git repository, how often requirements changed.
- Starting a command again while it is still running does not start a second run; you are told it is already running.

## Document View

The Document View shows a whole document, a section of it, or a filter result as one Markdown file. You edit headers and text there; saving writes back to the individual item files.

![A document opened as one Markdown file, one heading per item](../media/promotion/15_document_view.png)

### How to use

1. In the Explorer, click **Open as document** on a document row (or on a section row to open only that section). From the Command Palette, use **Doorstop: Open Document View**. From a filter result, use **Open as document** (see [Filter Notebooks](#filter-notebooks)).
2. Edit an item's heading or the text below it.
3. To add an item, click **+ New item below** above an item, type the heading and text, and save. **Cancel** removes the placeholder.
4. To delete an item, delete its block and save.
5. Press `Ctrl+S` to save.
6. Use **Review**, **Derive**, **Link**, problems, hover and `F12` inside the view as in an item file.
7. To edit other header fields (e.g. `status`, `ref`) in the view, list them in the setting `doorstop.documentView.fields`. They show up the next time a view opens.
8. If the files changed on disk, run **Doorstop: Reload Document View from Disk**.

### How it behaves

- The view is not a file; nothing is written until you save.
- On save, only items you changed are written, through Doorstop. Deleting items asks for confirmation first.
- If you break the block structure (e.g. remove an item's heading line), the problem is marked and the quick fix **Restore block structure** repairs it.
- Opening a document that is already open in a view switches to that view instead of opening a second one.
- Fields like `level`, `links` and `reviewed` cannot be edited in the view; a field listed in `doorstop.documentView.fields` is shown only for items that already have it.
- Undo, find/replace and the other editor features work as in any file.

## Canvas

The canvas places requirements on a board, shows their links and lets you edit links visually. A canvas is saved as a `*.doorstop.json` file.

![Canvas with items, their links and the ghost preview of linked items](../media/promotion/00_canvas_with_ghost.gif)

### How to use

1. Click **New Diagram** in the Commands view (or run **Doorstop: New Diagram**) and choose a file name. An existing `*.doorstop.json` opens in the canvas when you click it.
2. Add items: right-click an item in the Explorer and choose **Add to Diagram**, or drag a requirement onto the canvas.
3. Right-click an item on the canvas:
   - **Add Link to...** - then click the item it should link to.
   - **Add Linked Item...** - creates a new item in a document you pick, already linked.
   - **Remove from Diagram** - removes it from the canvas only.
4. Right-click a link and choose **Remove Link**.
5. Click **Ghost Preview** to see every item linked to the items on the canvas. Right-click a ghost item and choose **Add to Diagram** to keep it. **Exit Ghost Preview** hides the ghosts.
6. Use **Grid Layout** or **Hierarchical Layout** to arrange the items, **Show Headings** / **Hide Headings** for the labels, and **Legend** for the document colors.
7. Click an item to open its file in a preview tab beside the canvas; double-click to open it in a normal tab. Save the canvas with `Ctrl+S`.

### How it behaves

- **Add Link to...**, **Add Linked Item...** and **Remove Link** change the item files on disk immediately, through Doorstop. **Remove from Diagram** does not change any item.
- The `*.doorstop.json` file stores only which items are on the canvas and where. Items you place never move on their own; ghost items are arranged automatically around them.
- Items are colored by document. If an item file was moved, the canvas finds it by its UID and updates the stored path; items that no longer exist are kept and reported.

## Problems & Quick Fixes

The extension runs Doorstop's own validation and shows each problem at the field that causes it, and in the Problems panel.

![Doorstop problems in the Problems panel](../media/promotion/09_problem_report.png)

### How to use

1. Open the Problems panel (`Ctrl+Shift+M`), or open an item: problems are underlined at the affected field.
2. Put the cursor on a "needs review" problem (the `reviewed:` line) and press `Ctrl+.`, then choose **Do Review**.
3. Put the cursor on a suspect link and press `Ctrl+.`, then choose **Clear Suspect Link** (this link) or **Clear All Suspect Links** (every suspect link of the item).
4. Click **Refresh** in the Explorer title bar to check again.
5. Click the **Problems** button in the Explorer title bar to cycle **Automatic** → **On demand** → **Off**.
6. Untick problem kinds you don't want to see in the setting `doorstop.problems`.

![Quick fix: Do Review and Clear Suspect Link](../media/promotion/08_review_and_clear.gif)

### How it behaves

- **Automatic** (default): a check runs after every change and when the workspace opens. **On demand**: only on **Refresh** or **Generate Status Report**; the last problems stay visible. **Off**: all problems are cleared and no check runs.
- Checks run in the background; you can keep editing, navigating and running actions. A newer change cancels a running check, and only the newest result is shown. A check that takes longer than one second shows a small indicator; one started by **Refresh** shows a cancellable progress notification.
- Broken links (unknown UID, link to an inactive item, external reference not found) are errors; link-health and review findings are warnings.
- **Do Review** and **Clear Suspect Link** write the review stamp or link stamps into the item file. If the file has unsaved changes, you are asked to save first.
- Disabled documents are not checked.

## Navigation & Traceability

Follow links between requirements in both directions.

![Peek references of a requirement](../media/promotion/10_editor_in_editor_references.png)

### How to use

1. Put the cursor on a UID (e.g. in `links:`) and press `F12` to open that item. `Alt+Left` takes you back.
2. In an item file, press `Shift+F12` to list every item that links to it.
3. Hover over a UID to preview that item, including its links.
4. To trace up- and downstream, click **Show Call Hierarchy** on an item in the Explorer, or right-click in an item file and choose **Show Call Hierarchy**. Expand entries to follow the chain further; click an entry to open it.

![Show Call Hierarchy on an item in the Explorer](../media/promotion/11_reference_call_entry_point.png)

![Call hierarchy of a requirement, upstream and downstream](../media/promotion/12_refence_call.png)

### How it behaves

- Navigation, hover and the call hierarchy only read; they change nothing on disk.
- A UID-shaped text that does not name an existing item is not a link; `F12` does nothing there.
- With auto-reveal on, the Explorer follows the item you navigate to.

## Editor Integration

Help while editing an item file.

![Autocompletion of links in an item file](../media/promotion/05_autocomplete.gif)

### How to use

1. **Derive**: in an item with a `derived:` field, click **+ Derive Requirement** above it and pick the target document. The same is available as **Derive Requirement** in the Explorer context menu.
2. **Link autocomplete**: inside `links:`, start typing or press `Ctrl+Space`. Recently viewed items come first.
3. **Quick entry**: after a header field name (e.g. `status:`), press `Ctrl+Space` for values:
   - from a value list in `doorstop.quickEntry.valueLists`, e.g. `{"status": ["Draft", "Approved"]}`,
   - the current date and time for fields in `doorstop.quickEntry.dateTimeFields`,
   - values other items already use (`doorstop.quickEntry.suggestUsedValues`).
   Put these settings in the **Workspace** tab (`.vscode/settings.json`) to share them with your team. Quick entry also works in the Document View and filter notebooks.
4. **Hover**: hover a UID to preview the item.
5. **Fold the YAML header** of Markdown items with the fold arrow, or turn on **Fold YAML header on open** in the Explorer title bar.

### How it behaves

- Derive creates a new item in the chosen document, linked to the current one, and writes it to disk.
- Completion only inserts text into the editor; nothing is saved until you save.
- A field with a value list is offered only those values. Values with characters YAML treats specially are quoted.
- With folding on open, headers are folded also in the peek editor of references and the call hierarchy; a header you unfolded stays unfolded when you switch tabs.

## Attachments

Record results in an item's text: attach evidence from clipboard.

More details: [Attachments and Object Storage](object-storage.md).

From clipboard to assets folder:
![An item with a ticked test step and an inserted attachment link](../media/promotion/16_test_report_1.gif)

From clipboard to object storage e.g. MinIO:
![An item with a ticked test step and an inserted attachment link](../media/promotion/16_test_report_2.gif)

### How to use

1. **Checkboxes**: in an item's text, click inside the `[ ]` of a task line (`- [ ] Login works`) to tick it; click again to untick. This also works in the Document View. Save as usual.
2. **Attachments**: in an item's text, paste a file copied in the file manager, paste a screenshot, or drag files in while holding **Shift** (without Shift, VS Code just opens the file).
3. **Object storage** (optional, for large files):
   1. Set `doorstop.attachments.storage` to `objectStorage`.
   2. In your **User** settings, set `doorstop.attachments.objectStorage.endpoint`, and `.region` if your storage needs another one than `us-east-1`.
   3. Set `.bucket`, optionally `.prefix`, `.thresholdMB` and `.publicUrl`.
   4. Run **Doorstop: Set Object Storage Credentials** once and enter your access keys.
4. **Garage**: the endpoint is the S3 API port (default `http://localhost:3900`), the region must equal Garage's `s3_region` (commonly `garage`), and `publicUrl` is the bucket's website endpoint, e.g. `http://reports.web.garage.localhost:3902`, after `garage bucket website --allow reports`.

### How it behaves

- Ticking changes only the editor text; undo works and nothing is written until you save.
- Each attached file is copied into the document's `assets` folder and a link is inserted at the cursor. A file with the same name gets a new name instead of overwriting. `doorstop publish` includes the `assets` folder.
- With object storage, files larger than `thresholdMB` (`0` = all) are uploaded and linked as `{endpoint}/{bucket}/{key}` or `{publicUrl}/{key}`; smaller files still go to `assets`. Uploaded files are not written to the repository. Readers need read access to the bucket. If the upload fails, no link is inserted and the error names the file and the reason.
- Credentials stay in VS Code's secret storage. The endpoint and region are read only from User settings, so a workspace cannot send your credentials elsewhere.

## Filter Notebooks

Query items with YAML filters, like Obsidian Bases. Each cell is one filter; running it lists the matching items as a table.

More details: [Filters and Batch Edit](filters.md).

![Filter notebook with a nested filter and its result table](../media/promotion/13_filter_view.png)

### How to use

1. Run **Doorstop: New Filter Notebook**. The new notebook (`*.doorstop-filter`) starts with a cheat sheet, two filter examples and a [matrix](#test-report-matrix) example.
2. Write a filter in a cell and run it with ▶ or `Ctrl+Enter`. Examples:

   ```yaml
   reviewed == false
   ```

   ```yaml
   filters:
     and:
       - active == true
       - or:
           - reviewed == false
           - ref.isEmpty()
       - not:
           - header.startsWith("Change log")
       - hasChild: active == true
   order: [level, header, reviewed, links]
   ```

   - Conditions: `==` `!=` `<` `<=` `>` `>=`, `.contains()`, `.startsWith()`, `.isEmpty()`, `.isNotEmpty()` on built-in attributes (`uid`, `document`, `level`, `header`, `text`, `ref`, `active`, `normative`, `derived`, `reviewed`, `links`) and custom ones. Write levels as strings: `level >= "1.2"`.
   - Groups: `and:`, `or:`, `not:`, `hasChild:`, `hasParent:`.
   - `order:` picks the table columns.
   - `Ctrl+Space` completes keys, attributes, operators, document prefixes, UIDs and existing values.
3. Click a UID in the result to open the item. Click **Open as document** to edit all matched items in a [Document View](#document-view).
4. **Batch edit**: next to `filters:` add an `edit:` list, e.g. `edit: [{set: {testrun: "TR-1"}}]` (`set`, `add`, `remove`, `appendEntry`, `removeEntry`, `generateChildren`). Run the cell, tick the rows to change, press **Apply to selected** and confirm.

### How it behaves

- Running a filter only reads; the notebook stores your filters, not their results.
- Batch edit shows how many items will change and writes nothing until you confirm; then it writes the ticked items through Doorstop. Without an `edit:` section the result has no checkboxes.
- A filter that matches nothing says that no items matched. A condition on an attribute an item does not have simply does not match that item.
- Running one cell changes only that cell's output.

## Test Report Matrix

A notebook cell in the language `doorstop-matrix` shows which result each test had at each repository state, and whether that result was still valid there. Rows are the items the filter matches; columns are commits.

More details: [Test Report Matrix](test-report-matrix.md).

![Test report matrix: rows of test items, columns of commits, green and yellow cells](../media/promotion/17_test_report_matrix.png)

### How to use

1. In a filter notebook, add a code cell and set its language to `doorstop-matrix` (the notebook from **Doorstop: New Filter Notebook** already contains an example).
2. Write the cell:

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

   - `filter:` selects the rows; `columns:` the repository states; `show:` the field shown in each cell; `validity:` when a cell is green.
   - `scope: {at: release/1.0}` takes the rows from another state (default `HEAD`).
   - `preset: <name>` reuses sections saved in the setting `doorstop.matrix.presets`.
   - Hover a key for help; `Ctrl+Space` completes keys and values.
3. Run the cell.
4. Hover a yellow cell to see why it is not valid. Click a UID to open the item.
5. Click **Copy UIDs** to copy the rows as a comma-separated run list.
6. Add an `edit:` list (e.g. `- reset` to the document's attribute defaults) to change the row items, like batch edit.

### How it behaves

- Each cell shows the `show:` field as it was at that commit: green when it meets `validity:`, yellow when not, blank when there is no value.
- Past commits are read from git; your working copy is not touched. The header line of the result names the commit, the axes, the size and the time of evaluation.
- The result is saved in the notebook file.
- Mistakes are underlined while you type, and the cell is checked again before it runs; errors name the cause and a way out.
- `edit:` writes the row items through Doorstop, like batch edit.

## Comments on Items (GitHub / GitLab Issues)

Discuss items in the issue tracker of your repository, from VS Code or the browser. Every issue whose title matches the naming template for an item (default `{uid}:{summary}`, e.g. `REQ-001: wording`) is shown as a comment thread at the top of that item's file.

![An item file with an issue thread at the top: the issue text, its comments and the Reply, Close Issue and Open in Browser buttons](../media/promotion/20_issue_comments.png)

### How to use

1. Sign in once, depending on where the repository's `origin` remote is:
   - **github.com**: nothing to set up. VS Code asks you to sign in to GitHub when the first item opens.
   - **GitHub Enterprise** (GHE.com or Server): add the host to VS Code's setting `github-enterprise.uris` (before VS Code 1.141: `github-enterprise.uri`).
   - **gitlab.com and self-hosted GitLab**: install the [GitLab Workflow](https://marketplace.visualstudio.com/items?itemName=GitLab.gitlab-workflow) extension, run **GitLab: Authenticate** for your instance (self-hosted: a personal access token with scope `api`), then allow Doorstop access when asked.
2. Open an item file. Its issues appear as threads at the top of the file.
3. To answer, type in the thread's reply box and click **Reply**.
4. To start a discussion, click **+** in the gutter of the item file, type your comment and click **Create Issue**. Enter the summary for the title and pick the labels (pre-filled from `doorstop.issueComments.labels`).
5. Use the buttons in a thread's title: **Open in Browser** opens the issue page, **Close Issue** closes an open issue.
6. To see comments written in the browser, run **Doorstop: Refresh Issue Comments**.
7. To choose which issues are shown, set `doorstop.issueComments.state` (`open`, `closed` or `all`) and `doorstop.issueComments.filterLabels`.

### How it behaves

- An issue belongs to an item when its title equals the template `doorstop.issueComments.titleTemplate` with `{uid}` replaced by the item's UID; `{summary}` stands for any text. A template without `{uid}` is rejected with a message.
- A thread shows the issue text first, then its comments oldest first, each with author and time. An item can have several issues; each is its own thread, and **Create Issue** always creates a new one.
- A new issue holds the item file as it was saved, in a code block; your text becomes its first comment. The issue is not updated when the item changes later. Item files on disk are never changed.
- Comments are loaded when an item file opens; comments added in the tracker appear after **Doorstop: Refresh Issue Comments**. Changing the filter settings updates the threads without a reload.
- Threads appear only in the item file, not in the Document View or other views.
- Reopening and relabelling an issue are done in GitHub or GitLab.
- A reply or new issue that could not be sent (e.g. offline, not signed in, no permission) stays in the thread as **Not sent**, with a message naming the cause. Click **Resend** on it to send the same text again; nothing is resent automatically.
- The extension never asks for or stores a token; it uses VS Code's sign-in and sends it only to the host that sign-in belongs to. Text from the tracker is shown without running anything in it.
- Without a GitHub or GitLab remote, one message says so and no comments are loaded. In an untrusted workspace no sign-in is requested and nothing is sent.
- With `doorstop.issueComments.enabled` off, no threads are shown, no sign-in is requested and nothing is sent to the tracker.

## Publish

Publish documents as HTML, LaTeX or PDF, one at a time or all at once, including the traceability matrix.

![Publish in the Commands view with the format choice](../media/promotion/18_publish.png)

### How to use

1. Click **Publish** in the Commands view (or run **Doorstop: Publish**).
2. Pick a document, or **All documents - one file each**, or **All documents - combined run**.
3. Pick the format: HTML, LaTeX or PDF.
4. Choose the destination folder.
5. Optional: set `doorstop.publish.template` to a template in the document's `template` folder, and `doorstop.publish.noChildLinks` to leave out child links.

To produce the same PDFs in a GitLab or GitHub pipeline, see [Publish as PDF](publish-pdf.md).

### How it behaves

- Publishing writes output files to the destination only; the item files are not changed.
- When all documents are published, the output includes the traceability matrix with links across documents. A template kept next to one document is used for the others too.
- After an "All" run, a message names the output folder and how many documents were published. If one document fails, the run stops and the error names that document and the reason.
- PDF: the first time, the extension asks to place the PDF export script in your repository and then always uses that copy, so local and CI output match; your changes to it are kept. If the rendering tool is missing, the extension offers to install it. Each PDF is A4 with a running header; the traceability matrix is landscape.

## Settings

All settings are under **Settings** → **Extensions** → **Doorstop**, or search for `doorstop`.

![VS Code Settings editor filtered to Doorstop settings](../media/promotion/19_settings.png)

| Setting | Default | Effect |
| --- | --- | --- |
| `doorstop.problemReporting` | `automatic` | When problems are checked: `automatic` after every change, `onDemand` only on Refresh, `off` never. |
| `doorstop.problems` | all on | Problem kinds shown in the Problems panel and the Document View; untick a kind to hide it. |
| `doorstop.newDocument.itemFormat` | `yaml` | File format (`yaml` or `markdown`) of items in documents created afterwards with **Create Document**. |
| `doorstop.newDocument.separator` | none | Separator between prefix and number in new documents' UIDs, e.g. `-` for `REQ-001`. |
| `doorstop.newDocument.digits` | `3` | Number of digits in new documents' UIDs. |
| `doorstop.publish.template` | empty (Doorstop's) | Template for HTML and LaTeX publishing, from the document's `template` folder. |
| `doorstop.publish.noChildLinks` | off | Publish without child links (Doorstop's `--no-child-links`). |
| `doorstop.documentView.fields` | none | Header fields editable in Document Views, in this order. |
| `doorstop.foldYamlHeaderOnOpen` | off | Fold the YAML header of Markdown items when they open, also in peek editors. |
| `doorstop.quickEntry.valueLists` | none | Values offered per field, e.g. `{"status": ["Draft", "Approved"]}`. Best in `.vscode/settings.json`. |
| `doorstop.quickEntry.dateTimeFields` | none | Fields whose first suggestion is the current date and time (`YYYY-MM-DDThh:mm`). |
| `doorstop.quickEntry.suggestUsedValues` | on | Offer values a field already has in other items (not for fields with a value list or date/time). |
| `doorstop.matrix.presets` | none | Named matrix cell sections, picked with `preset: <name>`. Best in `.vscode/settings.json`. |
| `doorstop.attachments.storage` | `assets` | Where pasted or dropped files go: `assets` or `objectStorage`. |
| `doorstop.attachments.objectStorage.thresholdMB` | `10` | Larger files go to object storage; `0` uploads every file. |
| `doorstop.attachments.objectStorage.endpoint` | none | Object storage URL. User setting only; workspace values are ignored. |
| `doorstop.attachments.objectStorage.bucket` | none | Bucket for uploads. |
| `doorstop.attachments.objectStorage.prefix` | none | Prefix of every object key, e.g. `reports/`. |
| `doorstop.attachments.objectStorage.region` | `us-east-1` | Signing region. User setting only. |
| `doorstop.attachments.objectStorage.publicUrl` | none | Address readers open uploaded files from; empty uses `{endpoint}/{bucket}/{key}`. |
| `doorstop.issueComments.enabled` | on | Issue comments in item files; off means no sign-in and no requests. |
| `doorstop.issueComments.titleTemplate` | `{uid}:{summary}` | Issue title for an item; must contain `{uid}`. |
| `doorstop.issueComments.labels` | none | Default labels for issues created from VS Code (changeable per issue). |
| `doorstop.issueComments.state` | `open` | Show `open`, `closed` or `all` issues. |
| `doorstop.issueComments.filterLabels` | none | Show only issues with at least one of these labels. |
| `doorstop.timing.enabled` | off | Timing log for extension developers. |
