# Changelog

All notable changes to this project will be documented in this file.

## [1.0.0] - 2026-11-29

### Added

- Test report matrix: test results across tags and commits
- Filters: `uid in [...]` matches a list of UIDs
- Batch edit: `reset` restores the document's attribute defaults
- Documentation on [Read the Docs](https://doorstop-vscode.readthedocs.io/), one page per feature
- Comments on items through GitHub / GitLab issues

### Changed

- First stable release, no longer marked as Preview
- **Breaking:** requires `doorstop-vscode-server` 0.5.0 or newer
- Upgrade with `pip install --upgrade doorstop-vscode-server`, then restart

## [0.5.0] - 2026-11-04

### Added

- Autocomplete in filter notebook cells
- Batch edit from filter notebooks (`edit:` section)
- Quick entry of header field values (`doorstop.quickEntry.*`)
- Test reports: tick task-list checkboxes with one click
- Paste or Shift+drop files and screenshots into item text
- Optional upload of large attachments to MinIO / S3 storage

### Changed

- Requires VS Code 1.97 or newer
- **Breaking:** requires `doorstop-vscode-server` 0.4.0 or newer
- **Breaking:** object storage `endpoint` and `region` are User-only settings
- Each VS Code window runs its own server
- Canvas works offline; vis-network is bundled
- Links in hovers can only open files
- Server rejects requests with a foreign `Host` header

### Fixed

- Tree view reloads after save; expanded documents stay open
- Commands and views available while the server starts
- No "fetch failed" message while the server starts
- Problems check waits for the tree, faster startup
- Document view creates new items in typed order
- *Add to Diagram* uses the active diagram
- Diagram messages are in English
- Dropping a path containing `%` onto a diagram works
- Server change checks skip `node_modules` and `__pycache__`

## [0.4.0] - 2026-10-18

### Removed

- Traceability cross-link injection; publishing equals `doorstop publish`

### Added

- Fold the YAML header of Markdown items, optionally on open
- Disable/enable documents from the tree view via `.doorstop.skip`
- Problem checks run in a background process
- Setting `doorstop.problemReporting`: Automatic / On demand / Off
- The server reloads only changed documents
- Faster server on large trees and much faster publish
- Problem type "linked to inactive item"

### Fixed

- Child links match other case or zero padding (`req-1`)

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
