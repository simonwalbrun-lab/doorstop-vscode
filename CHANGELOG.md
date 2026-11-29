# Changelog

All notable changes to this project will be documented in this file.

## [1.0.0] - 2026-11-29

### Added

- Test report matrix: a `doorstop-matrix` cell in filter notebooks shows the filtered items at past repository states (tags, merge commits, every commit or named hashes), one field per cell, green when valid and yellow when not, with the causes in the tooltip; copy the row UIDs as a run list, `edit:` the rows, presets in `doorstop.matrix.presets`. New filter notebooks include an example
- Filters: `uid in ["REQ-001", "REQ-002"]`
- Batch edit: `reset` sets the fields of the document's attribute defaults back to their defaults
- User guide with screenshots: [doc/user-guide.md](doc/user-guide.md) explains how to use each feature and what it does
- Comments on items through GitHub / GitLab issues: issues named by `doorstop.issueComments.titleTemplate` (default `{uid}:{summary}`) are comment threads in the item's file. Reply from VS Code or the browser, and start a discussion from the gutter **+**: a new issue with labels that holds the item file, with your text as its first comment. **Resend** a reply or issue that could not be sent, **Close Issue** and **Open in Browser** from the thread. Filter by state and labels (closed issues are hidden by default). Sign-in uses VS Code's GitHub / GitHub Enterprise accounts or the GitLab Workflow extension (gitlab.com and self-hosted); no token is stored. Turn it off with `doorstop.issueComments.enabled`

### Changed

- First stable release: no longer marked as Preview in the Marketplace
- **Breaking:** requires `doorstop-vscode-server` 0.5.0 or newer (for the test report matrix). Run `pip install --upgrade doorstop-vscode-server` in the active Python environment, then *Doorstop: Restart Extension*

## [0.5.0] - 2026-11-04

### Added

- Autocomplete in filter notebook cells: keys, attribute names, operators and methods, document prefixes, UIDs and the values custom attributes already have
- Batch edit from filter notebooks: an `edit:` section sets, adds or removes fields, adds or removes list entries, or generates linked child items for the ticked result rows (*Apply to selected*)
- Quick entry of header field values: value lists, the current date and time and values used in other items as suggestions in item files and document views; filter notebooks offer only listed values where a batch edit writes (settings `doorstop.quickEntry.valueLists`, `.dateTimeFields`, `.suggestUsedValues`)
- Test reports: tick task-list checkboxes in item text with one click
- Paste or Shift+drop files and screenshots into item text; they are stored in the document's `assets` folder and linked
- Optional upload of large attachments to MinIO / S3-compatible storage (settings `doorstop.attachments.*`, command *Doorstop: Set Object Storage Credentials*)

### Changed

- Requires VS Code 1.97 or newer
- **Breaking:** requires `doorstop-vscode-server` 0.4.0 or newer. Run `pip install --upgrade doorstop-vscode-server` in the active Python environment, then *Doorstop: Restart Extension*
- **Breaking:** `doorstop.attachments.objectStorage.endpoint` and `.region` are User (machine) settings; values in workspace or folder settings are ignored, so move them to User settings. A repository can no longer send uploads, signed with your credentials, to a server it chooses
- Each VS Code window starts its own server on a free port, and the server exits with its window
- The diagram canvas ships its vis-network library and works offline; nothing is loaded from unpkg.com
- Links in hovers can only open files; other command links in item content do nothing
- The server rejects requests with a foreign `Host` header

### Fixed

- The tree view reloads after a file is saved in the editor; expanded documents stay open
- Commands and views are available while the server starts or the install prompt is open
- No "fetch failed" message while the server is still starting
- The problems check waits for the tree to load, so the two no longer slow each other down at startup
- New items typed in a row in a document view are created in the typed order
- *Add to Diagram* uses the active diagram when several are open
- Diagram messages are in English
- Dropping a path containing `%` onto a diagram works
- The server's change checks skip `node_modules` and `__pycache__`

## [0.4.0] - 2026-10-18

### Removed

- Traceability cross-link injection into Doorstop's publisher: setting `doorstop.publish.traceability`, request field `traceability` and the `python -m doorstop_server.publish` CI command. Publishing equals `doorstop publish`; links that skip a document level are not added to the matrix or child links. `doorstop.publish.noChildLinks` stays.

### Added

- Fold the YAML header of Markdown items, optionally folded on open (button in the Doorstop tree view title bar, setting `doorstop.foldYamlHeaderOnOpen`)
- Disable/enable documents from the tree view via `.doorstop.skip`
- Problem checks run in a separate background process; the editor and server stay responsive on large trees
- Setting `doorstop.problemReporting` (Automatic / On demand / Off) with a tree view button
- The server reloads only changed documents
- Faster server on large trees: libyaml, cached tree answers, cheaper change checks, much faster publish
- Problem type "linked to inactive item" (`doorstop.problems`), reported by newer Doorstop versions

### Fixed

- Published child links also list links written in another case or zero padding (`req-1` for `REQ-001`)

### Removed

- **Doorstop: Re-check Problems** (use Refresh)

## [0.3.0] - 2026-10-11

### Added

- Open sections and filter results as document
- Reload from disk lens in document views
- Setting `doorstop.documentView.fields` for editable header fields
- Server uses only VS Code's active Python environment
- **Doorstop: Restart Extension** replaces Restart Server
- Create projects and documents from empty folders
- Create Document moved to Commands view
- Publish all documents: one file each, or combined
- Publish as PDF, including landscape traceability matrix
- Published links include cross-document links
- Settings `doorstop.publish.traceability` and `doorstop.publish.noChildLinks`
- Server: `POST /publish`, `traceability`, `childLinks`, `sharedTemplate` options
- Diagram: moved items are found again by UID

### Changed

- Progress notifications for any operation over one second
- Diagram: New Diagram moved to Commands panel
- Diagram: layouts respect node size, headings wrap

### Removed

- Diagram: Open Traceability Graph command and title-bar buttons
- Diagram: Edit toolbar on canvas
- Diagram: status icons and red suspect border

### Fixed

- Publishing all documents failed without own `template` folder

## [0.2.0] - 2026-10-07

### Added

- Document View: edit a whole document as markdown
- Filter notebooks (`*.doorstop-filter`) with YAML filters
- Generate Status Report with Mermaid charts
- Publish `all` documents into one folder
- Timing (`doorstop.timing.enabled`) for developers
- Server: item `PATCH`/`DELETE`, `POST /filter`, insert position

### Changed

- Faster on large projects through caching
- Commands show progress, can't run twice
- Server: `GET /tree` returns items in level order

### Fixed

- Linux/macOS: server restart waits for old process

## [0.1.0] - 2026-09-11

### Added

- Canvas: collect items, traces, drag and drop
- Canvas: Grid and Hierarchical layouts
- Problems: Doorstop validation shown inline
- Review and suspect link Quick Fixes
- Call hierarchy for requirement items
- Go to Definition and Find All References for UIDs
- Derive Requirement names targets by relationship
- Create Document asks for parent document

### Changed

- Hover, completion and definitions resolve via server
- Tree rows carry only Add and Link
- Simplified icons, friendlier startup

### Fixed

- Reorder Document → Manual applies existing `index.yml`

## [0.0.4] - 2026-09-06

### Added

- Palette and sidebar commands for quick access
- Tree view item and document commands
- CodeLens to derive requirements downstream
- Autocomplete for upstream links with history

## [0.0.3] - 2026-09-05

### Added

- Tree view of all Doorstop items
- Canvas to collect items

## [0.0.2] - 2026-08-31

### Added

- Hover with clickable links in preview

## [0.0.1] - 2026-08-31

### Added

- Hover over links for preview

## Notes

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
